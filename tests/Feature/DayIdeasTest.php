<?php

use App\Models\Activity;
use App\Models\AiRun;
use App\Services\Ai\AiClient;
use App\Services\Ai\DayIdeas;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fakes\FakeAiClient;

function ideasAi(array $answers): FakeAiClient
{
    $fake = new FakeAiClient($answers);
    app()->instance(AiClient::class, $fake);
    config(['merrymile.ai.enabled' => true]);

    return $fake;
}

function ideasFor(int $day, int $n, bool $gem = true): array
{
    $idea = fn ($i) => ['title' => "Idea {$i} for day {$day}", 'why' => 'Fits the group.', 'interest' => 'Culture'];

    return ['day' => $day, 'ideas' => array_map($idea, range(1, $n)), 'gem' => $gem ? ['title' => "Gem for day {$day}", 'why' => 'Few visitors know it.', 'interest' => 'Food'] : null];
}

it('fills a day with 3 to 4 ideas and one hidden gem, for the group to review', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $day = $trip->days()->orderBy('day_number')->skip(1)->first();
    $day->activities()->delete();
    $fake = ideasAi([['days' => [ideasFor($day->day_number, 6)]]]);

    $this->actingAs($r['planner'])->post("/trips/{$trip->id}/ideas", ['day_id' => $day->id])
        ->assertSessionHas('toast', 'Added 5 ideas to review.');

    $added = Activity::where('day_id', $day->id)->get();
    expect($added)->toHaveCount(5)
        ->and($added->every(fn ($a) => $a->status === 'suggested' && $a->origin === 'ai'))->toBeTrue()
        ->and($added->where('gem', true))->toHaveCount(1)
        ->and($added->firstWhere('gem', true)->title)->toBe("Gem for day {$day->day_number}")
        ->and($added->first()->why)->toBe('Fits the group.')
        ->and(AiRun::where('task', DayIdeas::TASK)->where('trip_id', $trip->id)->exists())->toBeTrue();

    // The prompt holds places, dates, interests, ages and need labels: no names.
    $prompt = $fake->calls[0]['prompt'];
    expect($prompt)->not->toContain('Alex')->not->toContain('Morgan')->not->toContain('Sam Adult')
        ->and(json_decode($prompt, true)['days'][0]['ideas_wanted'])->toBe(4);

    // Shown to the group with the reason and the gem flag.
    $this->actingAs($r['viewer'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p
        ->where('trip.days', fn ($days) => collect($days)->firstWhere('id', $day->id)['items'][4]['gem'] === true));

    // A day that already has its ideas and gem is left alone.
    $this->actingAs($r['planner'])->post("/trips/{$trip->id}/ideas", ['day_id' => $day->id])
        ->assertSessionHas('toast', "Day {$day->day_number} already has ideas and a hidden gem.");
});

it('counts what is already planned and skips repeats', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $day = $trip->days()->orderBy('day_number')->skip(1)->first();
    $day->activities()->delete();
    $day->activities()->create(['title' => 'Idea 1 for day '.$day->day_number, 'status' => 'planned', 'position' => 1]);
    $fake = ideasAi([['days' => [ideasFor($day->day_number, 4)]]]);

    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/ideas", ['day_id' => $day->id]);

    expect(json_decode($fake->calls[0]['prompt'], true)['days'][0]['ideas_wanted'])->toBe(3)
        // "Idea 1" is already there, so only ideas 2 and 3 plus the gem are added.
        ->and(Activity::where('day_id', $day->id)->count())->toBe(4);
});

it('fills every day that needs ideas in one call', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $needing = DayIdeas::daysNeedingIdeas($trip->load('days.activities'));
    $fake = ideasAi([['days' => $needing->map(fn ($d) => ideasFor($d->day_number, 2))->all()]]);

    $this->actingAs($r['planner'])->post("/trips/{$trip->id}/ideas")->assertSessionHas('toast');

    expect($fake->calls)->toHaveCount(1)
        ->and(count(json_decode($fake->calls[0]['prompt'], true)['days']))->toBe(min($needing->count(), DayIdeas::MAX_DAYS_PER_CALL));
});

it('uses labelled samples while the AI is not connected', function () {
    config(['merrymile.ai.enabled' => false]);
    $r = tripWithRoles();
    $trip = $r['trip'];
    $day = $trip->days()->orderBy('day_number')->skip(1)->first();
    $day->activities()->delete();

    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/ideas", ['day_id' => $day->id])->assertSessionHas('toast');

    $added = Activity::where('day_id', $day->id)->get();
    expect($added)->toHaveCount(5)
        ->and($added->every(fn ($a) => str_ends_with($a->title, '(sample suggestion)')))->toBeTrue()
        ->and($added->where('gem', true))->toHaveCount(1);
});

it('lets only Trip Admins and Planners ask for ideas', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    config(['merrymile.ai.enabled' => false]);

    $this->actingAs($r['adult'])->post("/trips/{$trip->id}/ideas")->assertForbidden();
    $this->actingAs($r['viewer'])->post("/trips/{$trip->id}/ideas")->assertForbidden();
    $this->actingAs($r['outsider'])->post("/trips/{$trip->id}/ideas")->assertForbidden();
    $this->actingAs($r['planner'])->post("/trips/{$trip->id}/ideas")->assertRedirect();
});

it('keeps to the daily limit', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    ideasAi([]);
    config(['merrymile.ai.ideas_daily_limit' => 1]);
    AiRun::create(['user_id' => $r['planner']->id, 'task' => DayIdeas::TASK, 'status' => 'done', 'input' => []]);

    $this->actingAs($r['planner'])->post("/trips/{$trip->id}/ideas")
        ->assertSessionHas('toast', 'You have reached today’s limit for this. Try again tomorrow.');
});
