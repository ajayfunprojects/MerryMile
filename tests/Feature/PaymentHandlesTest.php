<?php

use App\Support\PaymentHandles;
use Inertia\Testing\AssertableInertia as Assert;

// "Pay with…" on Settle up: payment details on profiles, shown only to the person who owes money.

it('cleans what people type for each service and rejects what does not fit', function () {
    expect(PaymentHandles::clean('venmo', '@alex-morgan'))->toBe('alex-morgan')
        ->and(PaymentHandles::clean('venmo', 'https://venmo.com/alex-morgan'))->toBe('alex-morgan')
        ->and(PaymentHandles::clean('venmo', 'al ex'))->toBeFalse()
        ->and(PaymentHandles::clean('paypal', 'https://www.paypal.me/AlexM/'))->toBe('AlexM')
        ->and(PaymentHandles::clean('cashapp', '$alexm'))->toBe('alexm')
        ->and(PaymentHandles::clean('zelle', '+1 (415) 555-0100'))->toBe('(415) 555-0100')
        ->and(PaymentHandles::clean('zelle', 'Alex@Example.com'))->toBe('alex@example.com')
        ->and(PaymentHandles::clean('zelle', '555-0100'))->toBeFalse()
        ->and(PaymentHandles::clean('wise', ''))->toBeNull();
});

it('builds links that open each service ready to pay, and copy details where there is no link', function () {
    $opts = collect(PaymentHandles::options(['venmo' => 'alex-morgan', 'paypal' => 'AlexM', 'zelle' => 'alex@example.com', 'cashapp' => 'alexm', 'revolut' => 'alexm', 'wise' => 'alexm'], 4250, 'Merrymile · Assam'))->keyBy('kind');

    expect($opts->keys()->all())->toBe(['venmo', 'paypal', 'zelle', 'cashapp', 'revolut', 'wise'])
        ->and($opts['venmo'])->url->toBe('https://venmo.com/alex-morgan?txn=pay&amount=42.50&note=Merrymile+%C2%B7+Assam')->prefilled->toBeTrue()
        ->and($opts['paypal'])->url->toBe('https://paypal.me/AlexM/42.50USD')->prefilled->toBeTrue()
        ->and($opts['cashapp'])->url->toBe('https://cash.app/$alexm')->prefilled->toBeFalse()->handle->toBe('$alexm')
        ->and($opts['revolut']['url'])->toBe('https://revolut.me/alexm')
        ->and($opts['zelle'])->url->toBeNull()->handle->toBe('alex@example.com')->amount->toBe('42.50')
        ->and($opts['wise'])->url->toBeNull()->handle->toBe('@alexm');
});

it('lets people save their own payment details and explains mistakes', function () {
    $r = tripWithRoles();
    $sam = $r['adult']->selfTraveler;
    $profile = ['name' => $sam->full_name];

    $this->actingAs($r['adult'])->put("/travelers/{$sam->id}", $profile + ['pay' => ['venmo' => 'x', 'zelle' => '12']])
        ->assertSessionHasErrors(['pay.venmo', 'pay.zelle']);
    $this->actingAs($r['adult'])->put("/travelers/{$sam->id}", $profile + ['pay' => ['venmo' => '@sam-adult', 'paypal' => 'paypal.me/samadult', 'zelle' => '']])
        ->assertSessionHasNoErrors();
    expect($sam->fresh()->payment_handles)->toBe(['venmo' => 'sam-adult', 'paypal' => 'samadult']);

    // Saving the profile without the payment section leaves the details alone.
    $this->actingAs($r['adult'])->put("/travelers/{$sam->id}", $profile);
    expect($sam->fresh()->payment_handles)->toBe(['venmo' => 'sam-adult', 'paypal' => 'samadult']);

    $this->actingAs($r['adult'])->get("/travelers/{$sam->id}")->assertInertia(fn (Assert $p) => $p->where('traveler.pay.venmo', 'sam-adult'));
    $this->actingAs($r['planner'])->put("/travelers/{$sam->id}", $profile + ['pay' => ['venmo' => 'hacker']])->assertForbidden();
});

it('shows the recipient’s payment options only to the person who has to pay', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $alex = $r['admin']->selfTraveler;
    $sam = $r['adult']->selfTraveler;
    $alex->update(['payment_handles' => ['venmo' => 'alex-morgan', 'zelle' => 'alex@example.com']]);
    // Alex pays $60 split between Alex and Sam: Sam owes Alex $30.
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/expenses", ['title' => 'Boat', 'amount' => 60, 'category' => 'activities', 'spent_on' => '2026-11-28', 'split_type' => 'equal', 'travelers' => [$alex->id, $sam->id]])->assertSessionHasNoErrors();

    $this->actingAs($r['adult'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p
        ->where('trip.money.transfers.0.from', $sam->id)
        ->where('trip.money.transfers.0.pay.0.kind', 'venmo')
        ->where('trip.money.transfers.0.pay.0.url', fn ($u) => str_contains($u, 'amount=30.00'))
        ->where('trip.money.transfers.0.pay.1.handle', 'alex@example.com')
        ->where('trip.money.myPayDetails', false));

    // The person being paid, and anyone else on the trip, get no payment details.
    foreach (['admin', 'planner'] as $who) {
        $this->actingAs($r[$who])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p->where('trip.money.transfers.0.pay', []));
    }
    $this->actingAs($r['viewer'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p->where('trip.money', null));
    $this->actingAs($r['planner'])->get("/travelers/{$alex->id}")->assertInertia(fn (Assert $p) => $p->where('traveler.pay', null));
});

it('shows a family’s payment options to anyone in the paying family', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $alex = $r['admin']->selfTraveler;
    $alex->update(['payment_handles' => ['paypal' => 'AlexM']]);
    $lees = [$trip->travelers()->where('full_name', 'like', 'Jordan Lee%')->value('travelers.id'), $r['adult']->selfTraveler->id]; // Jordan Lee leads; the adult user is a member
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/families", ['name' => 'The Lees', 'members' => $lees]);
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/expenses", ['title' => 'Villa', 'amount' => 100, 'category' => 'stay', 'spent_on' => '2026-11-28', 'split_type' => 'equal', 'travelers' => array_merge([$alex->id], $lees)])->assertSessionHasNoErrors();

    $this->actingAs($r['adult'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p
        ->where('trip.money.familyTransfers.0.fromName', 'The Lees')
        ->where('trip.money.familyTransfers.0.pay.0.url', fn ($u) => str_starts_with($u, 'https://paypal.me/AlexM/')));
    $this->actingAs($r['planner'])->get("/trips/{$trip->id}")->assertInertia(fn (Assert $p) => $p->where('trip.money.familyTransfers.0.pay', []));
});
