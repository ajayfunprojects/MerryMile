<?php

namespace App\Support;

use App\Models\Trip;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Moving or resizing a trip from trip Settings.
 *
 * Everything planned moves with the new start date (days, stays, transfers). If the trip gets
 * shorter, the days past the new end are removed with their activities, stays are cut at the
 * new end, and transfers after it are removed. Longer trips get empty days at the end.
 * Flights and expenses are never moved: they are real bookings and real spending.
 */
class TripDates
{
    /**
     * What a change would remove, so the person can confirm first.
     *
     * @return array{shift:int, days:int, activities:int, stays:int, legs:int, trimmed:int}
     */
    public static function impact(Trip $trip, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $shift = (int) CarbonImmutable::parse($trip->start_date)->diffInDays($start, false);
        $count = (int) $start->diffInDays($end) + 1;
        $gone = $trip->days()->where('day_number', '>', $count)->withCount(['activities' => fn ($q) => $q->where('status', '!=', 'dismissed')])->get();
        $stays = $trip->stays()->get();
        $legs = $trip->legs()->get();
        $endIso = $end->toDateString();

        return [
            'shift' => $shift,
            'days' => $gone->count(),
            'activities' => (int) $gone->sum('activities_count'),
            'stays' => $stays->filter(fn ($s) => CarbonImmutable::parse($s->check_in)->addDays($shift)->toDateString() >= $endIso)->count(),
            'trimmed' => $stays->filter(function ($s) use ($shift, $endIso) {
                $in = CarbonImmutable::parse($s->check_in)->addDays($shift)->toDateString();
                $out = CarbonImmutable::parse($s->check_out)->addDays($shift)->toDateString();

                return $in < $endIso && $out > $endIso;
            })->count(),
            'legs' => $legs->filter(fn ($l) => CarbonImmutable::parse($l->date)->addDays($shift)->toDateString() > $endIso)->count(),
        ];
    }

    public static function apply(Trip $trip, CarbonImmutable $start, CarbonImmutable $end): void
    {
        $impact = self::impact($trip, $start, $end);
        $shift = $impact['shift'];
        $count = (int) $start->diffInDays($end) + 1;
        $endIso = $end->toDateString();

        DB::transaction(function () use ($trip, $start, $shift, $count, $endIso) {
            $trip->days()->where('day_number', '>', $count)->get()->each->delete(); // activities go with them
            foreach ($trip->days()->get() as $day) {
                $day->update(['date' => $start->addDays($day->day_number - 1)->toDateString()]);
            }
            for ($n = $trip->days()->max('day_number') + 1; $n <= $count; $n++) {
                $trip->days()->create(['day_number' => $n, 'date' => $start->addDays($n - 1)->toDateString()]);
            }

            foreach ($trip->stays()->get() as $s) {
                $in = CarbonImmutable::parse($s->check_in)->addDays($shift);
                $out = CarbonImmutable::parse($s->check_out)->addDays($shift);
                if ($in->toDateString() >= $endIso) {
                    $s->delete();

                    continue;
                }
                $s->update(['check_in' => $in->toDateString(), 'check_out' => $out->toDateString() > $endIso ? $endIso : $out->toDateString()]);
            }

            foreach ($trip->legs()->get() as $l) {
                $date = CarbonImmutable::parse($l->date)->addDays($shift)->toDateString();
                $date > $endIso ? $l->delete() : $l->update(['date' => $date]);
            }

            $trip->update(['start_date' => $start->toDateString(), 'end_date' => $endIso]);
        });
    }

    /** "3 days with 5 activities, 1 stay and 1 transfer will be removed. 1 stay will be cut short." */
    public static function describe(array $impact): ?string
    {
        $parts = [];
        if ($impact['days']) {
            $parts[] = $impact['days'].' '.($impact['days'] === 1 ? 'day' : 'days').($impact['activities'] ? ' with '.$impact['activities'].' '.($impact['activities'] === 1 ? 'activity' : 'activities') : '');
        }
        if ($impact['stays']) {
            $parts[] = $impact['stays'].' '.($impact['stays'] === 1 ? 'stay' : 'stays');
        }
        if ($impact['legs']) {
            $parts[] = $impact['legs'].' '.($impact['legs'] === 1 ? 'transfer' : 'transfers');
        }
        $out = $parts ? self::join($parts).' will be removed.' : '';
        if ($impact['trimmed']) {
            $out .= ($out ? ' ' : '').$impact['trimmed'].' '.($impact['trimmed'] === 1 ? 'stay' : 'stays').' will be cut short.';
        }

        return $out ?: null;
    }

    private static function join(array $l): string
    {
        return count($l) < 2 ? implode('', $l) : implode(', ', array_slice($l, 0, -1)).' and '.end($l);
    }
}
