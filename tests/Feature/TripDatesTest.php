<?php

use App\Models\User;
use App\Support\SampleTrip;
use Carbon\CarbonImmutable;

/** Trip Settings: changing a trip's dates moves the plan with it (TripDates). */
function datesTrip(): array
{
    $admin = User::factory()->create(['name' => 'Alex Morgan']);
    $trip = SampleTrip::createFor($admin, now()->addDays(30)->toDateString());

    return [$admin, $trip->fresh()];
}

$iso = fn ($d) => CarbonImmutable::parse($d)->toDateString();

it('moves days, stays and transfers when the start date moves, and leaves flights and expenses alone', function () use ($iso) {
    [$admin, $trip] = datesTrip();
    $nights = $trip->start_date->diffInDays($trip->end_date);
    $firstStay = $trip->stays()->first();
    $firstLeg = $trip->legs()->first();
    $acts = $trip->days()->withCount('activities')->get()->sum('activities_count');
    $new = $trip->start_date->toImmutable()->addDays(14);

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", ['start' => $new->toDateString(), 'nights' => $nights, 'dests' => $trip->destinationLabels()])
        ->assertSessionHasNoErrors();

    $trip->refresh();
    expect($iso($trip->start_date))->toBe($new->toDateString())
        ->and($iso($trip->end_date))->toBe($new->addDays($nights)->toDateString())
        ->and($iso($trip->days()->first()->date))->toBe($new->toDateString())
        ->and($iso($firstStay->fresh()->check_in))->toBe($iso(CarbonImmutable::parse($firstStay->check_in)->addDays(14)))
        ->and($iso($firstLeg->fresh()->date))->toBe($iso(CarbonImmutable::parse($firstLeg->date)->addDays(14)))
        ->and($trip->days()->withCount('activities')->get()->sum('activities_count'))->toBe($acts)
        ->and($trip->messages()->where('is_system', true)->latest('id')->first()->body)->toContain('Flights were not moved');
    $this->assertDatabaseHas('audit_logs', ['action' => 'trip.dates_changed', 'trip_id' => $trip->id]);
});

it('adds empty days when a trip gets longer', function () {
    [$admin, $trip] = datesTrip();
    $days = $trip->days()->count();
    $nights = $trip->start_date->diffInDays($trip->end_date);

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", ['start' => $trip->start_date->toDateString(), 'nights' => $nights + 3, 'dests' => $trip->destinationLabels()])
        ->assertSessionHasNoErrors();

    expect($trip->days()->count())->toBe($days + 3)
        ->and($trip->days()->get()->last()->activities()->count())->toBe(0);
});

it('asks before a shorter trip removes days, activities, stays and transfers, then removes them', function () use ($iso) {
    [$admin, $trip] = datesTrip();
    $body = ['start' => $trip->start_date->toDateString(), 'nights' => 3, 'dests' => $trip->destinationLabels()];

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", $body)->assertSessionHasErrors('start');
    expect($trip->fresh()->days()->count())->toBe(11);

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", $body + ['confirm' => true])->assertSessionHasNoErrors();
    $trip->refresh();
    $end = $iso($trip->end_date);
    expect($trip->days()->count())->toBe(4)
        ->and($trip->stays()->get()->every(fn ($s) => $iso($s->check_out) <= $end && $iso($s->check_in) < $end))->toBeTrue()
        ->and($trip->legs()->get()->every(fn ($l) => $iso($l->date) <= $end))->toBeTrue();
});

it('keeps the start date of a trip that has started, but lets its length change', function () {
    [$admin, $trip] = datesTrip();
    $trip->update(['start_date' => now()->subDays(2)->toDateString(), 'end_date' => now()->addDays(5)->toDateString()]);

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", ['start' => now()->addDays(10)->toDateString(), 'nights' => 7, 'dests' => ['India']])
        ->assertSessionHasErrors('start');
    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", ['start' => now()->subDays(2)->toDateString(), 'nights' => 10, 'dests' => $trip->destinationLabels(), 'confirm' => true])
        ->assertSessionHasNoErrors();
    expect($trip->fresh()->start_date->diffInDays($trip->fresh()->end_date))->toEqual(10);
});

it('replaces the places and needs at least one', function () {
    [$admin, $trip] = datesTrip();
    $body = ['start' => $trip->start_date->toDateString(), 'nights' => $trip->start_date->diffInDays($trip->end_date)];

    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", $body + ['dests' => []])->assertSessionHasErrors('dests');
    $this->actingAs($admin)->patch("/trips/{$trip->id}/dates", $body + ['dests' => ['India: Assam', 'Bhutan']])->assertSessionHasNoErrors();
    expect($trip->fresh()->destinationLabels())->toBe(['India: Assam', 'Bhutan'])
        ->and($trip->messages()->where('is_system', true)->where('body', 'like', '%changed the trip dates%')->exists())->toBeFalse();
});
