<?php

use App\Models\BookingClick;

it('sends only the place, dates and guest counts to Stay22, with our affiliate ID and campaign', function () {
    config(['services.stay22.aid' => 'test_aid']);
    $r = tripWithRoles();
    $stay = $r['trip']->stays()->first();

    $res = $this->actingAs($r['adult'])->get("/go/stay/{$stay->id}?site=vrbo&from=home")->assertRedirect();
    $url = $res->headers->get('Location');
    parse_str(parse_url($url, PHP_URL_QUERY), $q);

    expect($url)->toStartWith('https://www.stay22.com/allez/vrbo?')
        ->and($q['aid'])->toBe('test_aid')
        ->and($q['checkin'])->toBe($stay->check_in->toDateString())
        ->and($q['checkout'])->toBe($stay->check_out->toDateString())
        ->and((int) $q['adults'])->toBeGreaterThan(0)
        ->and($url)->toContain('campaign=merrymile&campaign=home');
    // Nothing personal: no traveler names or emails anywhere in the link.
    foreach ($r['trip']->travelers as $t) {
        expect(urldecode($url))->not->toContain($t->full_name)->not->toContain($t->firstName().' ');
    }
    expect(urldecode($url))->not->toContain('@');
    // Only these keys leave Merrymile.
    expect(array_diff(array_keys($q), ['aid', 'lat', 'lng', 'address', 'checkin', 'checkout', 'adults', 'children', 'childrenAges', 'campaign']))->toBe([]);

    $click = BookingClick::first();
    expect($click->trip_id)->toBe($r['trip']->id)->and($click->site)->toBe('vrbo')->and($click->source)->toBe('home');
});

it('counts children by age and adults separately', function () {
    config(['services.stay22.aid' => 'test_aid']);
    $r = tripWithRoles();
    $trip = $r['trip'];
    $stay = $trip->stays()->first();
    $stay->update(['room_assignments' => []]); // everyone on the trip
    $minors = $trip->travelers()->get()->filter(fn ($t) => $t->isMinor());
    $adults = $trip->travelers()->count() - $minors->count();

    $url = $this->actingAs($r['admin'])->get("/go/stay/{$stay->id}")->headers->get('Location');
    parse_str(parse_url($url, PHP_URL_QUERY), $q);
    expect($url)->toStartWith('https://www.stay22.com/allez/roam?')->and((int) $q['adults'])->toBe($adults);
    if ($minors->isNotEmpty()) {
        expect((int) $q['children'])->toBe($minors->count())
            ->and($q['childrenAges'])->toBe($minors->map(fn ($t) => $t->age())->implode(','));
    }
});

it('falls back to a plain Booking.com search without an affiliate ID', function () {
    config(['services.stay22.aid' => null]);
    $r = tripWithRoles();
    $stay = $r['trip']->stays()->first();

    $this->actingAs($r['admin'])->get("/trips/{$r['trip']->id}")->assertInertia(fn ($p) => $p->where('trip.book.sites', ['booking']));
    $url = $this->actingAs($r['admin'])->get("/go/stay/{$stay->id}?site=expedia")->headers->get('Location');
    expect($url)->toStartWith('https://www.booking.com/searchresults.html?')->toContain('checkin='.$stay->check_in->toDateString());
});

it('counts clicks from the trip Overview, and treats an unknown source as the stay card', function () {
    $r = tripWithRoles();
    $stay = $r['trip']->stays()->first();

    $this->actingAs($r['admin'])->get("/go/stay/{$stay->id}?site=booking&from=overview")->assertRedirect();
    $this->actingAs($r['admin'])->get("/go/stay/{$stay->id}?site=booking&from=somewhere")->assertRedirect();

    expect(BookingClick::orderBy('id')->pluck('source')->all())->toBe(['overview', 'stay_card']);
});
