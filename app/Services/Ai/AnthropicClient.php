<?php

namespace App\Services\Ai;

use Anthropic\Beta\Messages\BetaWebSearchTool20260209;
use Anthropic\Client;
use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;

/**
 * Calls Claude through the official Anthropic PHP SDK.
 *
 * - Structured outputs: the answer must match the JSON schema.
 * - Server-side fallback: if the model declines for policy reasons, the API retries on its
 *   default fallback model inside the same call (beta server-side-fallback-2026-07-01).
 * - The system prompt is cached, so repeat calls pay less for it.
 * - research(): Claude's web search tool. The answer comes back as text with citations, each
 *   citation a short verbatim passage from a web page with its link and title. (Citations and a
 *   JSON schema don't mix, so research() reads the cited text instead of asking for JSON.)
 */
class AnthropicClient implements AiClient
{
    public function __construct(private readonly string $model) {}

    public function json(string $system, string $prompt, array $schema, string $effort, int $maxTokens): AiResult
    {
        $started = microtime(true);
        try {
            $client = new Client; // reads ANTHROPIC_API_KEY
            $message = $client->beta->messages->create(
                model: $this->model,
                maxTokens: $maxTokens,
                system: [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]],
                messages: [['role' => 'user', 'content' => $prompt]],
                outputConfig: [
                    'effort' => $effort,
                    'format' => ['type' => 'json_schema', 'schema' => $schema],
                ],
                fallbacks: 'default',
                betas: ['server-side-fallback-2026-07-01'],
            );
        } catch (APIStatusException|APIConnectionException $e) {
            throw $this->failure($e);
        }

        if ($message->stopReason === 'refusal') {
            throw new AiException('The AI could not plan this request. Try different wording or places.', false);
        }
        if ($message->stopReason === 'max_tokens') {
            throw new AiException('The plan came back incomplete. Please try again, or try fewer places.', true);
        }

        $text = '';
        foreach ($message->content as $block) {
            if ($block->type === 'text') {
                $text .= $block->text;
            }
        }
        $data = json_decode($text, true);
        if (! is_array($data)) {
            throw new AiException('The AI returned an answer we could not read. Please try again.', true);
        }

        return new AiResult(
            data: $data,
            model: $message->model,
            inputTokens: $message->usage->inputTokens + (int) $message->usage->cacheCreationInputTokens,
            outputTokens: $message->usage->outputTokens,
            cacheReadTokens: (int) $message->usage->cacheReadInputTokens,
            durationMs: (int) round((microtime(true) - $started) * 1000),
        );
    }

    public function research(string $system, string $prompt, int $maxSearches, int $maxTokens): AiResult
    {
        $started = microtime(true);
        try {
            $client = new Client; // reads ANTHROPIC_API_KEY
            $message = $client->beta->messages->create(
                model: $this->model,
                maxTokens: $maxTokens,
                system: [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]],
                messages: [['role' => 'user', 'content' => $prompt]],
                tools: [BetaWebSearchTool20260209::with(maxUses: $maxSearches)],
                outputConfig: ['effort' => 'low'],
                fallbacks: 'default',
                betas: ['server-side-fallback-2026-07-01'],
            );
        } catch (APIStatusException|APIConnectionException $e) {
            throw $this->failure($e);
        }

        if ($message->stopReason === 'refusal') {
            throw new AiException('The AI could not look this up. Please try again later.', false);
        }

        // Text blocks, in order. A block that quotes a web page carries the quoted passages.
        $segments = [];
        foreach ($message->content as $block) {
            if ($block->type !== 'text') {
                continue;
            }
            $quotes = [];
            foreach ($block->citations ?? [] as $c) {
                if (($c->type ?? null) === 'web_search_result_location' && $c->url !== '') {
                    $quotes[] = ['text' => (string) $c->citedText, 'url' => (string) $c->url, 'source' => (string) ($c->title ?? '')];
                }
            }
            $segments[] = ['text' => $block->text, 'quotes' => $quotes];
        }

        return new AiResult(
            data: ['segments' => $segments, 'stop' => (string) ($message->stopReason ?? '')],
            model: $message->model,
            inputTokens: $message->usage->inputTokens + (int) $message->usage->cacheCreationInputTokens,
            outputTokens: $message->usage->outputTokens,
            cacheReadTokens: (int) $message->usage->cacheReadInputTokens,
            durationMs: (int) round((microtime(true) - $started) * 1000),
            webSearches: (int) ($message->usage->serverToolUse?->webSearchRequests ?? 0),
        );
    }

    private function failure(APIStatusException|APIConnectionException $e): AiException
    {
        if ($e instanceof APIConnectionException) {
            return new AiException('Could not reach the AI service. Please try again.', true, $e);
        }
        $type = $e->type?->value;

        return match (true) {
            in_array($type, ['rate_limit_error', 'overloaded_error'], true) => new AiException('The AI service is busy right now. Please try again in a minute.', true, $e),
            $type === 'authentication_error' => new AiException('The AI service is not set up correctly (the API key was rejected).', false, $e),
            default => new AiException('The AI service returned an error. Please try again.', true, $e),
        };
    }
}
