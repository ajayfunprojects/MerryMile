<?php

namespace App\Support;

use App\Models\Expense;
use App\Models\ExpenseShare;
use App\Models\Settlement;
use App\Models\Stay;
use App\Models\Traveler;
use App\Models\Trip;
use App\Models\TripFamily;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * When someone accepts an invite that was sent for a traveler already on the trip, that traveler becomes them.
 * Their account's own profile is kept; the trip's records move onto it, so nobody shows up twice.
 */
class TravelerLink
{
    /** Profile fields copied from the invited traveler when the account's own profile leaves them empty. */
    private const FILL = ['date_of_birth', 'gender', 'home_city', 'home_airport', 'passport_expiry', 'passport_number', 'medical_notes', 'interests', 'payment_handles'];

    public static function claim(Trip $trip, Traveler $invited, User $user): Traveler
    {
        $self = $user->selfTraveler;

        return DB::transaction(function () use ($trip, $invited, $user, $self) {
            if (! $self) {
                $invited->update(['linked_user_id' => $user->id, 'owner_user_id' => $user->id]);
                $user->unsetRelation('selfTraveler');

                return $invited;
            }
            $fresh = ! $self->trips()->exists();
            self::fill($self, $invited, $fresh);
            self::moveOnTrip($trip, $invited, $self);

            // Minors the invited profile looked after are now looked after by this person too.
            $minorIds = $invited->minors()->pluck('travelers.id')->all();
            if ($minorIds) {
                $self->minors()->syncWithoutDetaching($minorIds);
            }
            // The invited profile was only a placeholder: remove it unless it is still used on another trip.
            if (! $invited->trips()->exists()) {
                $invited->delete();
            }

            return $self;
        });
    }

    private static function fill(Traveler $self, Traveler $from, bool $fresh): void
    {
        $changes = [];
        foreach (self::FILL as $f) {
            if (empty($self->{$f}) && ! empty($from->{$f})) {
                $changes[$f] = $from->{$f};
            }
        }
        // A brand-new account starts with a default nationality; the trip admin's entry is more likely right.
        if ($fresh && $from->nationality) {
            $changes['nationality'] = $from->nationality;
        }
        if ($changes) {
            $self->update($changes);
        }
        if ($self->requirements()->doesntExist()) {
            foreach ($from->requirements as $r) {
                $self->requirements()->create($r->only(['category', 'label', 'severity']));
            }
        }
        // Health details copied over keep the consent they were saved with.
        if (! $self->health_consent_at && $from->health_consent_at) {
            $self->forceFill(['health_consent_at' => $from->health_consent_at, 'health_consent_by' => $from->health_consent_by])->save();
        }
    }

    private static function moveOnTrip(Trip $trip, Traveler $from, Traveler $to): void
    {
        $a = $from->id;
        $b = $to->id;
        if ($trip->tripTravelers()->where('traveler_id', $b)->exists()) {
            $trip->tripTravelers()->where('traveler_id', $a)->delete();
        } else {
            $trip->tripTravelers()->where('traveler_id', $a)->update(['traveler_id' => $b]);
        }
        $trip->tripTravelers()->where('billed_to_traveler_id', $a)->update(['billed_to_traveler_id' => $b]);

        Expense::where('trip_id', $trip->id)->where('paid_by_traveler_id', $a)->update(['paid_by_traveler_id' => $b]);
        $expenseIds = Expense::where('trip_id', $trip->id)->pluck('id');
        ExpenseShare::whereIn('expense_id', $expenseIds)->where('traveler_id', $a)->update(['traveler_id' => $b]);
        ExpenseShare::whereIn('expense_id', $expenseIds)->where('charged_to_traveler_id', $a)->update(['charged_to_traveler_id' => $b]);
        Settlement::where('trip_id', $trip->id)->where('from_traveler_id', $a)->update(['from_traveler_id' => $b]);
        Settlement::where('trip_id', $trip->id)->where('to_traveler_id', $a)->update(['to_traveler_id' => $b]);
        TripFamily::where('trip_id', $trip->id)->where('lead_traveler_id', $a)->update(['lead_traveler_id' => $b]);

        foreach (Stay::where('trip_id', $trip->id)->get() as $stay) {
            $rooms = $stay->room_assignments ?? [];
            if (array_key_exists((string) $a, $rooms)) {
                $rooms[(string) $b] = $rooms[(string) $a];
                unset($rooms[(string) $a]);
                $stay->update(['room_assignments' => $rooms]);
            }
        }
    }
}
