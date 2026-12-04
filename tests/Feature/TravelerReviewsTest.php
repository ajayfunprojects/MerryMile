<?php

use App\Models\ActivityReview;
use App\Models\AiRun;
use App\Models\User;
use App\Services\Ai\AiClient;
use App\Services\Ai\TravelerReviews;
use App\Support\SampleTrip;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fakes\FakeAiClient;

/** An answer as research() returns it: text pieces, the cited ones with their quoted passages. */
function reviewAnswer(): array
{
    $q = fn ($text, $url, $title = 'A page') => ['text' => $text, 'url' => $url, 'source' => $title];

    return ['segments' => [
        ['text' => "Summary: Travelers love the early boat ride but warn it gets busy.\n[Loved] ", 'quotes' => []],
        ['text' => 'The mist at dawn is magical.', 'quotes' => [$q('We went at 6am and the mist over the water was unreal.', 'https://www.reddit.com/r/IndiaTravel/comments/abc/umiam/')]],
        ['text' => "\n[Mixed] ", 'quotes' => []],
        ['text' => 'Weekends are crowded.', 'quotes' => [$q('Saturday was packed with tour buses, go on a weekday.', 'https://www.tripadvisor.com/ShowUserReviews-g1-d2.html')]],
        ['text' => "\n[Tip] Bring a jacket, it is cold on the water.", 'quotes' => []], // no quote: dropped
        ['text' => "\nThat is all I found.", 'quotes' => []],
    ]];
}

function reviewsAi(array $answers): FakeAiClient
{
    $fake = new FakeAiClient($answers);
    app()->instance(AiClient::class, $fake);
    config(['merrymile.ai.enabled' => true]);

    return $fake;
}

function aiActivity($trip, string $title = 'Sunrise boat ride on Umiam Lake')
{
    $day = $trip->days()->orderBy('day_number')->skip(1)->first();

    return $day->activities()->create(['title' => $title, 'status' => 'suggested', 'origin' => 'ai', 'position' => 99]);
}

it('finds traveler reviews and keeps only points backed by a quote and a link', function () {
    $r = tripWithRoles();
    $a = aiActivity($r['trip']);
    $fake = reviewsAi([reviewAnswer()]);

    $this->actingAs($r['adult'])->post("/activities/{$a->id}/reviews")->assertRedirect()->assertSessionMissing('toast');

    $review = ActivityReview::sole();
    expect($review->summary)->toBe('Travelers love the early boat ride but warn it gets busy.')
        ->and($review->points)->toHaveCount(2)
        ->and($review->points[0]['tone'])->toBe('good')
        ->and($review->points[0]['quotes'][0]['source'])->toBe('Reddit · r/IndiaTravel')
        ->and($review->points[1]['tone'])->toBe('mixed')
        ->and($review->points[1]['quotes'][0]['source'])->toBe('tripadvisor.com')
        ->and($review->expires_at->isAfter(now()->addDays(29)))->toBeTrue();

    // Logged with the cost of the web searches; the AI saw the activity and the place only.
    $run = AiRun::where('task', TravelerReviews::TASK)->sole();
    expect((float) $run->cost_usd)->toBeGreaterThan(0.02)
        ->and(json_decode($fake->calls[0]['prompt'], true))->toBe(['activity' => 'Sunrise boat ride on Umiam Lake', 'place' => TravelerReviews::placeFor($a)]);

    // Everyone on the trip sees it, Viewers too.
    $this->actingAs($r['viewer'])->get("/trips/{$r['trip']->id}")->assertInertia(fn (Assert $p) => $p
        ->where('trip.days', fn ($days) => collect($days)->flatMap(fn ($d) => $d['items'])->firstWhere('id', $a->id)['reviews']['points'][0]['quotes'][0]['url'] === 'https://www.reddit.com/r/IndiaTravel/comments/abc/umiam/'));
});

it('reuses a lookup for the same activity and place, on any trip', function () {
    $r = tripWithRoles();
    $a = aiActivity($r['trip']);
    $fake = reviewsAi([reviewAnswer()]);
    $this->actingAs($r['admin'])->post("/activities/{$a->id}/reviews");

    // Another group, same activity at the same place: no second search.
    $other = User::factory()->create();
    $trip2 = SampleTrip::createFor($other);
    $b = aiActivity($trip2);
    expect(TravelerReviews::placeFor($b))->toBe(TravelerReviews::placeFor($a));
    $this->actingAs($other)->post("/activities/{$b->id}/reviews")->assertRedirect();

    expect($fake->calls)->toHaveCount(1)
        ->and(AiRun::where('task', TravelerReviews::TASK)->count())->toBe(1);
});

it('says so when no traveler reviews are found', function () {
    $r = tripWithRoles();
    $a = aiActivity($r['trip'], 'Obscure thing');
    reviewsAi([['segments' => [['text' => 'Summary: No traveler reviews found.', 'quotes' => []]]]]);

    $this->actingAs($r['planner'])->post("/activities/{$a->id}/reviews")->assertSessionHas('toast', 'No traveler reviews found for this one yet.');
    expect(ActivityReview::sole()->expires_at->isBefore(now()->addDays(8)))->toBeTrue();
});

it('lets everyone but Viewers look up reviews, for suggested activities only', function () {
    $r = tripWithRoles();
    $a = aiActivity($r['trip']);
    config(['merrymile.ai.enabled' => false]); // samples, no cost

    $this->actingAs($r['viewer'])->post("/activities/{$a->id}/reviews")->assertForbidden();
    $this->actingAs($r['outsider'])->post("/activities/{$a->id}/reviews")->assertForbidden();
    foreach (['admin', 'planner', 'adult'] as $role) {
        $this->actingAs($r[$role])->post("/activities/{$a->id}/reviews")->assertRedirect();
    }
    expect(ActivityReview::sole()->sample)->toBeTrue();

    // Activities people typed themselves may hold personal details, so they never go to the AI.
    $own = $a->day->activities()->create(['title' => 'Dinner at Aunt Priya’s', 'status' => 'planned', 'origin' => 'user', 'position' => 100]);
    $this->actingAs($r['admin'])->post("/activities/{$own->id}/reviews")->assertStatus(422);
});

it('keeps to the daily limit for new lookups', function () {
    $r = tripWithRoles();
    $a = aiActivity($r['trip']);
    reviewsAi([]);
    config(['merrymile.ai.reviews_daily_limit' => 1]);
    AiRun::create(['user_id' => $r['adult']->id, 'task' => TravelerReviews::TASK, 'status' => 'done', 'input' => []]);

    $this->actingAs($r['adult'])->post("/activities/{$a->id}/reviews")
        ->assertSessionHas('toast', 'You have reached today’s limit for this. Try again tomorrow.');
});

it('clips long quotes and ignores links that are not web pages', function () {
    $long = str_repeat('word ', 100);
    $parsed = TravelerReviews::parse([
        ['text' => '[Loved] Great.', 'quotes' => [['text' => $long, 'url' => 'https://example.com/a', 'source' => 'x']]],
        ['text' => "\n[Tip] Go early.", 'quotes' => [['text' => 'Early is best.', 'url' => 'javascript:alert(1)', 'source' => 'x']]],
    ]);

    expect($parsed['points'])->toHaveCount(1)
        ->and(mb_strlen($parsed['points'][0]['quotes'][0]['text']))->toBeLessThanOrEqual(281)
        ->and($parsed['points'][0]['quotes'][0]['text'])->toEndWith('…');
});

it('reads answers in other formats: bold, bullets, several quotes on one line', function () {
    $q = fn ($t, $u) => ['text' => $t, 'url' => $u, 'source' => 'x'];
    $parsed = TravelerReviews::parse([
        ['text' => "I'll search for reviews.", 'quotes' => []],
        ['text' => "**Summary:** Most visitors call it the highlight of Kaziranga.\n\n- **[Loved]** ", 'quotes' => []],
        ['text' => 'Close sightings of rhinos', 'quotes' => [$q('We saw six rhinos within an hour.', 'https://www.reddit.com/r/india/comments/x/')]],
        ['text' => ' and ', 'quotes' => []],
        ['text' => 'friendly drivers.', 'quotes' => [$q('Our driver spotted everything first.', 'https://www.tripadvisor.in/r1')]],
        ['text' => "\n- **[Tip]** ", 'quotes' => []],
        ['text' => 'Book the 7am slot.', 'quotes' => [$q('The 7am drive had the best light.', 'https://blog.example.com/kaziranga')]],
    ]);

    expect($parsed['summary'])->toBe('Most visitors call it the highlight of Kaziranga.')
        ->and($parsed['points'])->toHaveCount(2)
        ->and($parsed['points'][0]['tone'])->toBe('good')
        ->and($parsed['points'][0]['text'])->toBe('Close sightings of rhinos and friendly drivers.')
        ->and($parsed['points'][0]['quotes'])->toHaveCount(2)
        ->and($parsed['points'][1]['tone'])->toBe('tip')
        ->and($parsed['points'][1]['quotes'][0]['source'])->toBe('blog.example.com');
});
