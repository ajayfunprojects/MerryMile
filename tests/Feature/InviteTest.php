<?php

use App\Models\Expense;
use App\Models\ExpenseShare;
use App\Models\Traveler;
use App\Models\TripInvite;
use App\Models\User;
use App\Notifications\TripInvitation;
use App\Support\SampleTrip;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

it('lets a Trip Admin invite someone by email', function () {
    Notification::fake();
    $r = tripWithRoles();

    $this->actingAs($r['planner'])->post("/trips/{$r['trip']->id}/invites", ['email' => 'kim@example.com', 'role' => 'adult_traveler'])->assertForbidden();
    $this->actingAs($r['admin'])->post("/trips/{$r['trip']->id}/invites", ['email' => 'Kim@Example.com', 'role' => 'adult_traveler', 'addons' => ['treasurer']])->assertRedirect();

    $invite = TripInvite::first();
    expect($invite->email)->toBe('kim@example.com')->and($invite->addons)->toBe(['treasurer']);
    Notification::assertSentOnDemand(TripInvitation::class, fn ($n, $channels, $notifiable) => $notifiable->routes['mail'] === 'kim@example.com');

    $this->actingAs($r['admin'])->get("/trips/{$r['trip']->id}")->assertInertia(fn (Assert $p) => $p->where('trip.invites.0.email', 'kim@example.com'));
});

it('brings a new person into the trip through the invite link', function () {
    $r = tripWithRoles();
    $invite = $r['trip']->invites()->create(['email' => 'kim@example.com', 'role' => 'adult_traveler', 'addons' => [], 'token' => str_repeat('a', 40), 'expires_at' => now()->addDays(7)]);

    // A guest sees the invite and is sent back to it after registering.
    $this->get("/invites/{$invite->token}")->assertOk()->assertInertia(fn (Assert $p) => $p->where('invite.trip', $r['trip']->name));
    $this->post('/register', ['name' => 'Kim Lee', 'email' => 'kim@example.com', 'password' => 'password-1', 'password_confirmation' => 'password-1'])
        ->assertRedirect("/invites/{$invite->token}");

    $kim = User::where('email', 'kim@example.com')->first();
    $this->actingAs($kim)->post("/invites/{$invite->token}/accept")->assertRedirect("/trips/{$r['trip']->id}");

    expect($r['trip']->members()->where('user_id', $kim->id)->value('role'))->toBe('adult_traveler')
        ->and($r['trip']->travelers()->whereKey($kim->selfTraveler->id)->exists())->toBeTrue()
        ->and($invite->fresh()->accepted_at)->not->toBeNull();

    // The link works once.
    $this->actingAs(User::factory()->create())->post("/invites/{$invite->token}/accept")->assertStatus(410);
});

it('adds Viewers as members without making them travelers', function () {
    $r = tripWithRoles();
    $invite = $r['trip']->invites()->create(['email' => 'gran@example.com', 'role' => 'viewer', 'addons' => [], 'token' => str_repeat('b', 40), 'expires_at' => now()->addDays(7)]);
    $gran = User::factory()->create();

    $this->actingAs($gran)->post("/invites/{$invite->token}/accept")->assertRedirect();
    expect($r['trip']->travelers()->whereKey($gran->selfTraveler->id)->exists())->toBeFalse();
    $this->actingAs($r['admin'])->get("/trips/{$r['trip']->id}")->assertInertia(fn (Assert $p) => $p->where('trip.otherMembers.1.role', 'viewer'));
});

it('rejects expired invites', function () {
    $r = tripWithRoles();
    $invite = $r['trip']->invites()->create(['email' => 'late@example.com', 'role' => 'planner', 'addons' => [], 'token' => str_repeat('c', 40), 'expires_at' => now()->subDay()]);

    $this->get("/invites/{$invite->token}")->assertInertia(fn (Assert $p) => $p->where('invite', null));
    $this->actingAs(User::factory()->create())->post("/invites/{$invite->token}/accept")->assertStatus(410);
});

it('links the invited traveler to the new account instead of adding them twice', function () {
    Notification::fake();
    $r = tripWithRoles();
    $trip = $r['trip'];
    $placeholder = $trip->travelers()->whereNull('linked_user_id')->get()->first(fn ($t) => ! $t->isMinor());
    $trip->tripTravelers()->where('traveler_id', $placeholder->id)->update(['arrival_flight' => 'AI 731']);
    $count = $trip->travelers()->count();

    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/travelers/{$placeholder->id}/invite", ['email' => 'pat@example.com']);
    $invite = TripInvite::where('traveler_id', $placeholder->id)->first();

    $pat = User::factory()->create(['email' => 'pat@example.com']);
    $this->actingAs($pat)->post("/invites/{$invite->token}/accept")->assertRedirect("/trips/{$trip->id}");

    $self = $pat->fresh()->selfTraveler;
    expect($trip->travelers()->count())->toBe($count)
        ->and($trip->travelers()->whereKey($self->id)->exists())->toBeTrue()
        ->and($trip->tripTravelers()->where('traveler_id', $self->id)->value('arrival_flight'))->toBe('AI 731')
        ->and($self->date_of_birth?->toDateString())->toBe($placeholder->date_of_birth->toDateString())
        ->and(Traveler::find($placeholder->id))->toBeNull()
        ->and($trip->members()->where('user_id', $pat->id)->value('role'))->toBe('adult_traveler');

    // Now that they have an account, the admin sees no Send invite for them.
    $this->actingAs($r['admin'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p->where('trip.travelers', fn ($ts) => collect($ts)->firstWhere('id', $self->id)['hasLogin'] === true));
});

it('moves the trip’s records onto an existing account’s own profile', function () {
    Notification::fake();
    $r = tripWithRoles();
    $trip = $r['trip'];
    $placeholder = $trip->travelers()->whereNull('linked_user_id')->get()->first(fn ($t) => ! $t->isMinor());
    $paid = Expense::where('trip_id', $trip->id)->where('paid_by_traveler_id', $placeholder->id)->count();
    $shares = ExpenseShare::whereIn('expense_id', Expense::where('trip_id', $trip->id)->pluck('id'))->where('traveler_id', $placeholder->id)->count();

    // Pat already uses Merrymile on another trip.
    $pat = User::factory()->create(['email' => 'pat@example.com']);
    $other = SampleTrip::createFor($pat);
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/travelers/{$placeholder->id}/invite", ['email' => 'pat@example.com']);
    $invite = TripInvite::where('traveler_id', $placeholder->id)->first();
    $this->actingAs($pat)->post("/invites/{$invite->token}/accept")->assertRedirect();

    $self = $pat->fresh()->selfTraveler;
    expect($trip->travelers()->whereKey($self->id)->exists())->toBeTrue()
        ->and($trip->travelers()->whereKey($placeholder->id)->exists())->toBeFalse()
        ->and($other->travelers()->whereKey($self->id)->exists())->toBeTrue()
        ->and(Expense::where('trip_id', $trip->id)->where('paid_by_traveler_id', $self->id)->count())->toBe($paid)
        ->and(ExpenseShare::whereIn('expense_id', Expense::where('trip_id', $trip->id)->pluck('id'))->where('traveler_id', $self->id)->count())->toBe($shares);
    $this->actingAs($pat)->get("/trips/{$trip->id}")->assertOk();
});

it('keeps the invite and says so when the email cannot be sent', function () {
    $r = tripWithRoles();
    Notification::shouldReceive('route')->andThrow(new RuntimeException('mail service down'));

    $this->actingAs($r['admin'])->post("/trips/{$r['trip']->id}/invites", ['email' => 'kim@example.com', 'role' => 'adult_traveler'])
        ->assertRedirect()->assertSessionHas('toast', fn ($t) => str_contains($t, 'could not be sent'));
    expect(TripInvite::where('email', 'kim@example.com')->exists())->toBeTrue();
});
