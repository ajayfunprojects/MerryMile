<?php

namespace App\Services\Pricing;

use App\Models\Stay;

/**
 * Hotel booking links through Stay22 (docs/SERVICES.md). Merrymile earns a commission on bookings made through them.
 *
 * Only the place, dates and number of guests (children as ages) leave Merrymile: never names or other personal data.
 * Without STAY22_AID the links fall back to a plain Booking.com search, which earns nothing.
 */
class Stay22
{
    /** Sites a traveler can pick. "roam" lets Stay22 choose the site most likely to suit them. */
    public const SITES = ['roam', 'booking', 'expedia', 'vrbo'];

    /** Where in Merrymile the link was opened, for Stay22's campaign reports and our click counts. */
    public const SOURCES = ['stay_card', 'home', 'overview'];

    public static function enabled(): bool
    {
        return filled(config('services.stay22.aid'));
    }

    /** @return list<string> The sites to offer: all of them with an affiliate ID, otherwise Booking.com only. */
    public static function sites(): array
    {
        return self::enabled() ? self::SITES : ['booking'];
    }

    /**
     * What a search for this stay sends: place, dates and guests.
     *
     * @return array{place: string, lat: ?float, lng: ?float, checkin: string, checkout: string, adults: int, childAges: list<int>}
     */
    public static function search(Stay $stay): array
    {
        $trip = $stay->trip;
        $travelers = $trip->travelers()->get();
        // People assigned to a room in this stay, or everyone on the trip.
        $assigned = array_map('intval', array_keys($stay->room_assignments ?? []));
        $guests = $travelers->filter(fn ($t) => in_array($t->id, $assigned, true));
        if ($guests->isEmpty()) {
            $guests = $travelers;
        }
        $children = $guests->filter(fn ($t) => $t->isMinor())->map(fn ($t) => (int) $t->age())->values()->all();
        $countries = $trip->destinations()->pluck('country')->unique()->values();

        return [
            'place' => $countries->count() === 1 ? $stay->city.', '.$countries[0] : $stay->city,
            'lat' => $stay->lat !== null ? (float) $stay->lat : null,
            'lng' => $stay->lng !== null ? (float) $stay->lng : null,
            'checkin' => $stay->check_in->toDateString(),
            'checkout' => $stay->check_out->toDateString(),
            'adults' => max(1, $guests->count() - count($children)),
            'childAges' => $children,
        ];
    }

    /** @param array{place: string, lat: ?float, lng: ?float, checkin: string, checkout: string, adults: int, childAges: list<int>} $q */
    public static function url(string $site, array $q, string $source): string
    {
        if (! self::enabled()) {
            return self::bookingSearch($q);
        }
        $params = ['aid' => config('services.stay22.aid')];
        if ($q['lat'] !== null && $q['lng'] !== null) {
            $params += ['lat' => $q['lat'], 'lng' => $q['lng']];
        }
        $params += [
            'address' => $q['place'],
            'checkin' => $q['checkin'],
            'checkout' => $q['checkout'],
            'adults' => $q['adults'],
        ];
        if ($q['childAges']) {
            $params += ['children' => count($q['childAges']), 'childrenAges' => implode(',', $q['childAges'])];
        }
        $path = in_array($site, self::SITES, true) ? $site : 'roam';

        // "campaign" may repeat; Stay22 splits values on "-", so use "_".
        return 'https://www.stay22.com/allez/'.$path.'?'.http_build_query($params, '', '&', PHP_QUERY_RFC3986)
            .'&campaign=merrymile&campaign='.rawurlencode($source);
    }

    /** @param array{place: string, checkin: string, checkout: string, adults: int, childAges: list<int>} $q */
    private static function bookingSearch(array $q): string
    {
        $query = http_build_query([
            'ss' => $q['place'],
            'checkin' => $q['checkin'],
            'checkout' => $q['checkout'],
            'group_adults' => $q['adults'],
            'group_children' => count($q['childAges']),
            'no_rooms' => 1,
        ], '', '&', PHP_QUERY_RFC3986);
        foreach ($q['childAges'] as $age) {
            $query .= '&age='.$age;
        }

        return 'https://www.booking.com/searchresults.html?'.$query;
    }
}
