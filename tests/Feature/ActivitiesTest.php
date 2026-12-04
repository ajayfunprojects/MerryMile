<?php

use App\Models\Activity;
use App\Models\User;
use App\Support\SampleTrip;

/** Plan > Activities: moving, booking references and costs (dev plan 7a). */
function firstActivity($trip): Activity
{
    return Activity::whereIn('day_id', $trip->days()->pluck('id'))->where('status', '!=', 'suggested')->orderBy('id')->first();
}

it('lets Admins and Planners move an activity to another day of the same trip only', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $a = firstActivity($trip);
    $day5 = $trip->days()->where('day_number', 5)->first();

    foreach (['adult', 'viewer', 'outsider'] as $role) {
        $this->actingAs($r[$role])->patch("/activities/{$a->id}", ['day_id' => $day5->id])->assertForbidden();
    }
    $this->actingAs($r['planner'])->patch("/activities/{$a->id}", ['day_id' => $day5->id])->assertSessionHasNoErrors();
    expect($a->fresh()->day_id)->toBe($day5->id);

    $other = SampleTrip::createFor(User::factory()->create());
    $this->actingAs($r['admin'])->patch("/activities/{$a->id}", ['day_id' => $other->days()->first()->id])->assertSessionHasErrors('day_id');
    expect($a->fresh()->day_id)->toBe($day5->id);
});

it('saves a booking reference that travelers see and Viewers do not', function () {
    $r = tripWithRoles();
    $a = firstActivity($r['trip']);
    $this->actingAs($r['admin'])->patch("/activities/{$a->id}", ['status' => 'booked', 'conf' => 'SAFARI-4471'])->assertSessionHasNoErrors();
    expect($a->fresh()->confirmation)->toBe('SAFARI-4471');

    $find = fn ($page) => collect($page->toArray()['props']['trip']['days'])->flatMap(fn ($d) => $d['items'])->firstWhere('id', $a->id);
    $this->actingAs($r['adult'])->get("/trips/{$r['trip']->id}")->assertInertia(fn ($page) => expect($find($page)['conf'])->toBe('SAFARI-4471'));
    $this->actingAs($r['viewer'])->get("/trips/{$r['trip']->id}")->assertInertia(fn ($page) => expect($find($page)['conf'])->toBeNull());
});

it('lets only money people set what an activity cost, and only they see it', function () {
    $r = tripWithRoles();
    $a = firstActivity($r['trip']);
    foreach (['planner', 'adult', 'viewer', 'outsider'] as $role) {
        $this->actingAs($r[$role])->patch("/activities/{$a->id}/cost", ['actual' => 120])->assertForbidden();
    }
    $this->actingAs($r['admin'])->patch("/activities/{$a->id}/cost", ['actual' => 120.5])->assertSessionHasNoErrors();
    expect((float) $a->fresh()->actual_cost)->toBe(120.5);

    $find = fn ($page) => collect($page->toArray()['props']['trip']['days'])->flatMap(fn ($d) => $d['items'])->firstWhere('id', $a->id);
    $this->actingAs($r['admin'])->get("/trips/{$r['trip']->id}")->assertInertia(fn ($page) => expect($find($page)['actual'])->toEqual(120.5));
    $this->actingAs($r['planner'])->get("/trips/{$r['trip']->id}")->assertInertia(fn ($page) => expect($find($page)['actual'])->toBeNull()->and($find($page)['hasActual'])->toBeTrue());
});
