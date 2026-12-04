<?php

use App\Services\Ai\AiClient;
use Tests\Fakes\FakeAiClient;

/*
 * Recommendations are never for sale (CLAUDE.md). The AI that picks trips, day ideas, hidden gems and
 * reviews must not know about booking partners or commissions, so it can't favour them.
 */

const PARTNER_WORDS = ['commission', 'affiliate', 'stay22', 'viator', 'klook', 'getyourguide', 'tiqets', 'booking.com', 'expedia', 'vrbo', 'partner'];

function partnerWordsIn(string $text): array
{
    return array_values(array_filter(PARTNER_WORDS, fn ($w) => str_contains(mb_strtolower($text), $w)));
}

it('keeps booking partners and commissions out of the AI code', function () {
    foreach (glob(app_path('Services/Ai/*.php')) as $file) {
        $code = file_get_contents($file);
        expect(partnerWordsIn($code))->toBe([], basename($file).' mentions a booking partner or commission')
            ->and($code)->not->toContain('Services\\Pricing')
            ->and($code)->not->toContain('BookingClick');
    }
});

it('sends the AI no partner or commission details when it recommends', function () {
    $fake = new FakeAiClient;
    app()->instance(AiClient::class, $fake);
    config(['merrymile.ai.enabled' => true]);
    $r = tripWithRoles();
    $trip = $r['trip'];
    $day = $trip->days()->orderBy('day_number')->skip(1)->first();

    $fake->answers = [
        ['title' => 'Tea tasting', 'why' => 'Good fit.', 'interest' => 'Food'],
        ['days' => [['day' => $day->day_number, 'ideas' => [], 'gem' => null]]],
        ['segments' => [['text' => 'Summary: No traveler reviews found.', 'quotes' => []]]],
    ];
    $this->actingAs($r['admin'])->post("/days/{$day->id}/suggest");
    $day->activities()->delete();
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/ideas", ['day_id' => $day->id]);
    $a = $day->activities()->create(['title' => 'Tea tasting', 'status' => 'suggested', 'origin' => 'ai', 'position' => 1]);
    $this->actingAs($r['admin'])->post("/activities/{$a->id}/reviews");

    expect($fake->calls)->toHaveCount(3);
    foreach ($fake->calls as $call) {
        expect(partnerWordsIn($call['system'].' '.$call['prompt']))->toBe([]);
    }
});
