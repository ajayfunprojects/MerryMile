<?php

use App\Models\AuditLog;
use App\Models\Traveler;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

function profile(Traveler $t, array $over = []): array
{
    return array_merge(['name' => $t->full_name, 'interests' => [], 'needs' => []], $over);
}

it('needs consent before saving health details, and records who gave it', function () {
    $user = User::factory()->create();
    $me = $user->selfTraveler;

    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['allergy' => ['Peanuts']]]))
        ->assertSessionHasErrors('health_consent');
    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['medNote' => 'Asthma']))
        ->assertSessionHasErrors('health_consent');
    expect($me->fresh()->requirements()->count())->toBe(0)->and($me->fresh()->medical_notes)->toBeNull();

    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['allergy' => ['Peanuts']], 'health_consent' => true]))
        ->assertSessionHasNoErrors();
    $me->refresh();
    expect($me->needs()['allergy'])->toBe(['Peanuts'])
        ->and($me->health_consent_at)->not->toBeNull()
        ->and($me->health_consent_by)->toBe($user->id)
        ->and(AuditLog::where('action', 'health.consented')->where('entity_id', $me->id)->exists())->toBeTrue();

    // Once given, later saves do not ask again.
    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['allergy' => ['Peanuts', 'Dairy'], 'mobility' => ['Limited walking']]]))
        ->assertSessionHasNoErrors();
    $this->actingAs($user)->get("/travelers/{$me->id}")
        ->assertInertia(fn (Assert $p) => $p->where('traveler.healthConsent.by', $user->name));
});

it('does not ask for consent for diet alone', function () {
    $user = User::factory()->create();
    $me = $user->selfTraveler;

    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['diet' => ['Vegan']]]))->assertSessionHasNoErrors();
    expect($me->fresh()->health_consent_at)->toBeNull();
});

it('withdraws consent when every health detail is removed', function () {
    $user = User::factory()->create();
    $me = $user->selfTraveler;
    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['allergy' => ['Peanuts']], 'medNote' => 'Asthma', 'health_consent' => true]));

    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['diet' => ['Vegan']]]))->assertSessionHasNoErrors();
    $me->refresh();
    expect($me->health_consent_at)->toBeNull()
        ->and($me->health_consent_by)->toBeNull()
        ->and(AuditLog::where('action', 'health.withdrawn')->where('entity_id', $me->id)->exists())->toBeTrue();

    // Adding health details again asks again.
    $this->actingAs($user)->put("/travelers/{$me->id}", profile($me, ['needs' => ['allergy' => ['Eggs']]]))->assertSessionHasErrors('health_consent');
});

it('lets a parent consent for their child, and asks again for details saved before consent existed', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post('/travelers', ['name' => 'Riley Kid', 'age' => 8]);
    $kid = Traveler::where('full_name', 'Riley Kid')->first();
    // Details saved before this rule existed have no consent on record.
    $kid->requirements()->create(['category' => 'allergy', 'label' => 'Peanuts']);

    $this->actingAs($user)->get("/travelers/{$kid->id}")->assertInertia(fn (Assert $p) => $p->where('traveler.healthConsent', null));
    $this->actingAs($user)->put("/travelers/{$kid->id}", profile($kid, ['dob' => $kid->date_of_birth->toDateString(), 'needs' => ['allergy' => ['Peanuts']]]))
        ->assertSessionHasErrors('health_consent');
    $this->actingAs($user)->put("/travelers/{$kid->id}", profile($kid, ['dob' => $kid->date_of_birth->toDateString(), 'needs' => ['allergy' => ['Peanuts']], 'health_consent' => true]))
        ->assertSessionHasNoErrors();
    expect($kid->fresh()->health_consent_by)->toBe($user->id);
});

it('shows who consented only to people who manage the profile', function () {
    $r = tripWithRoles();
    $sam = $r['adult']->selfTraveler;
    $this->actingAs($r['adult'])->put("/travelers/{$sam->id}", profile($sam, ['needs' => ['allergy' => ['Shellfish']], 'health_consent' => true]))->assertSessionHasNoErrors();

    $this->actingAs($r['adult'])->get("/travelers/{$sam->id}")->assertInertia(fn (Assert $p) => $p->where('traveler.healthConsent.by', $r['adult']->name));
    $this->actingAs($r['planner'])->get("/travelers/{$sam->id}")->assertInertia(fn (Assert $p) => $p->where('traveler.healthConsent', null));
});
