<?php

use App\Models\AuditLog;
use App\Models\ChatMessage;
use App\Models\Expense;
use App\Models\Traveler;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use App\Support\SampleTrip;
use Inertia\Testing\AssertableInertia as Assert;

it('deletes an account and the trips only that person is on', function () {
    $user = User::factory()->create();
    $trip = SampleTrip::createFor($user);
    $selfId = $user->selfTraveler->id;

    $this->actingAs($user)->delete('/account', ['password' => 'password', 'confirm' => 'DELETE'])
        ->assertRedirect('/login')->assertSessionHas('toast', 'Your account has been deleted.');

    $this->assertGuest();
    expect(User::find($user->id))->toBeNull()
        ->and(Trip::find($trip->id))->toBeNull()
        ->and(Traveler::find($selfId))->toBeNull()
        ->and(Traveler::where('owner_user_id', $user->id)->exists())->toBeFalse();
});

it('needs the password and the word DELETE', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->delete('/account', ['password' => 'wrong', 'confirm' => 'DELETE'])->assertSessionHasErrors('password');
    $this->actingAs($user)->delete('/account', ['password' => 'password', 'confirm' => 'delete'])->assertSessionHasErrors('confirm');
    $this->actingAs($user)->delete('/account', ['password' => 'password'])->assertSessionHasErrors('confirm');
    expect(User::find($user->id))->not->toBeNull();

    // Accounts made with Google or Microsoft have no password: the word is enough.
    $social = User::factory()->create(['password' => null, 'auth_provider' => 'google']);
    $this->actingAs($social)->delete('/account', ['confirm' => 'DELETE'])->assertRedirect('/login');
    expect(User::find($social->id))->toBeNull();
});

it('is only for the signed-in person', function () {
    $this->delete('/account', ['confirm' => 'DELETE'])->assertRedirect('/login');
});

it('makes the only Trip Admin of a shared trip hand it over first', function () {
    $r = tripWithRoles();

    $this->actingAs($r['admin'])->get('/account')
        ->assertInertia(fn (Assert $p) => $p->where('deleteBlockers.0.name', $r['trip']->name));
    $this->actingAs($r['admin'])->delete('/account', ['password' => 'password', 'confirm' => 'DELETE'])
        ->assertSessionHas('toast', 'Make someone else Trip Admin of your shared trips first.');
    expect(User::find($r['admin']->id))->not->toBeNull();

    // Other roles are never blocked.
    $this->actingAs($r['planner'])->get('/account')->assertInertia(fn (Assert $p) => $p->where('deleteBlockers', []));
});

it('keeps a shared trip going and removes the person’s details from it', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    TripMember::where('trip_id', $trip->id)->where('user_id', $r['planner']->id)->update(['role' => 'trip_admin']);

    $self = $r['admin']->selfTraveler;
    $self->update(['passport_number' => 'X1234567', 'medical_notes' => 'Asthma', 'date_of_birth' => '1985-04-02', 'home_city' => 'Austin', 'payment_handles' => ['venmo' => 'alex-m'], 'email' => 'alex@example.com']);
    $self->requirements()->firstOrCreate(['category' => 'diet', 'label' => 'Vegetarian']);
    // Someone the admin added (a child in the sample trip), still on the trip.
    $child = Traveler::where('owner_user_id', $r['admin']->id)->where('id', '!=', $self->id)->whereHas('trips', fn ($q) => $q->whereKey($trip->id))->first();
    $child->update(['passport_number' => 'C7654321', 'medical_notes' => 'Peanuts']);

    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/expenses", ['title' => 'Hotel', 'amount' => 400, 'category' => 'stay', 'spent_on' => '2026-11-13', 'split_type' => 'equal', 'travelers' => $trip->tripTravelers()->pluck('traveler_id')->all()])->assertSessionHasNoErrors();
    ChatMessage::create(['trip_id' => $trip->id, 'user_id' => $r['admin']->id, 'body' => 'See you there']);
    $total = Expense::where('trip_id', $trip->id)->sum('amount');

    $this->actingAs($r['admin'])->delete('/account', ['password' => 'password', 'confirm' => 'DELETE'])->assertRedirect('/login');

    $trip->refresh();
    $self->refresh();
    $child->refresh();
    expect($trip->exists)->toBeTrue()
        ->and($trip->owner_user_id)->toBe($r['planner']->id)
        ->and(Expense::where('trip_id', $trip->id)->sum('amount'))->toBe($total)
        // Their own profile stays only as an empty placeholder for the group's rooms and money.
        ->and($self->full_name)->toBe('Former traveler')
        ->and($self->linked_user_id)->toBeNull()
        ->and($self->owner_user_id)->toBe($r['planner']->id)
        ->and($self->passport_number)->toBeNull()
        ->and($self->medical_notes)->toBeNull()
        ->and($self->date_of_birth)->toBeNull()
        ->and($self->home_city)->toBeNull()
        ->and($self->payment_handles)->toBeNull()
        ->and($self->email)->toBeNull()
        ->and($self->requirements()->count())->toBe(0)
        // People they managed pass to the trip's Admin, without passport number or medical notes.
        ->and($child->owner_user_id)->toBe($r['planner']->id)
        ->and($child->passport_number)->toBeNull()
        ->and($child->medical_notes)->toBeNull()
        ->and(AuditLog::where('action', 'account.deleted')->where('trip_id', $trip->id)->exists())->toBeTrue();

    // The group still sees the trip, the expense and the message, without the person's name.
    $this->actingAs($r['planner'])->get("/trips/{$trip->id}")->assertOk()
        ->assertInertia(fn (Assert $p) => $p->where('trip.chat', fn ($msgs) => collect($msgs)->contains(fn ($m) => $m['text'] === 'See you there' && $m['who']['name'] === 'Former member')));
});

it('lets a traveler leave without changing the trip for everyone else', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $samSelf = $r['adult']->selfTraveler;
    $others = $trip->tripTravelers()->count();

    $this->actingAs($r['adult'])->delete('/account', ['password' => 'password', 'confirm' => 'DELETE'])->assertRedirect('/login');

    expect($trip->members()->where('user_id', $r['adult']->id)->exists())->toBeFalse()
        ->and($trip->fresh()->owner_user_id)->toBe($r['admin']->id)
        ->and($trip->tripTravelers()->count())->toBe($others)
        ->and($samSelf->fresh()->full_name)->toBe('Former traveler')
        ->and($samSelf->fresh()->owner_user_id)->toBe($r['admin']->id);
    $this->actingAs($r['admin'])->get("/trips/{$trip->id}")->assertOk();
});
