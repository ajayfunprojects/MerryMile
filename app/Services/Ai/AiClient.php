<?php

namespace App\Services\Ai;

/**
 * One way to ask a model for JSON that matches a schema. The real implementation calls
 * Claude; tests bind a fake so they never spend money.
 */
interface AiClient
{
    /**
     * @param  array<string, mixed>  $schema  JSON schema the answer must match
     *
     * @throws AiException
     */
    public function json(string $system, string $prompt, array $schema, string $effort, int $maxTokens): AiResult;

    /**
     * Ask a question the model answers by searching the web. The answer's data is
     * ['segments' => list<array{text: string, quotes: list<array{text: string, url: string, source: string}>}>]:
     * the answer text in pieces, each with the passages it quotes from web pages (verbatim, with links).
     *
     * @throws AiException
     */
    public function research(string $system, string $prompt, int $maxSearches, int $maxTokens): AiResult;
}
