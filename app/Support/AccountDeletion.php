<?php

namespace App\Support;

use App\Models\AuditLog;
use App\Models\Traveler;
use App\Models\Trip;
use App\Models\TripInvite;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * "Delete my account" (Privacy Policy, sections 8 and 9).
 *
 * - Trips only this person is on are deleted with everything in them.
 * - Trips shared with others carry on: ownership passes to another Trip Admin. If this person is the
 *   only Trip Admin of such a trip, deletion is refused until they make someone else Admin.
 * - Their own traveler profile is deleted, or, where a continuing trip still needs it (rooms, expenses,
 *   a child's linked adult), emptied of every personal detail and renamed "Former traveler", so the
 *   group's plans and money still add up.
 * - Other profiles they manage (children, people without a login) are deleted, or, where a continuing
 *   trip still needs them, handed to that trip's Admin without passport number or medical notes
 *   (Trip Admins never see passport numbers).
 * - Chat messages stay, shown as "Former member". Votes, sessions and reset links are removed.
 */
class AccountDeletion
{
    /** Shared trips where this person is the only Trip Admin. These block deletion. */
    public static function blockers(User $user): Collection
    {
        return Trip::query()
            ->whereHas('members', fn ($q) => $q->where('user_id', $user->id)->where('role', 'trip_admin'))
            ->whereDoesntHave('members', fn ($q) => $q->where('role', 'trip_admin')->where('user_id', '!=', $user->id))
            ->whereHas('members', fn ($q) => $q->where('user_id', '!=', $user->id))
            ->orderBy('name')
            ->get(['id', 'name']);
    }

    public static function delete(User $user): void
    {
        DB::transaction(function () use ($user) {
            // Trips nobody else is on (or that this person created and nobody else is on) go entirely.
            $mine = Trip::query()
                ->where(fn ($q) => $q->where('owner_user_id', $user->id)->orWhereHas('members', fn ($m) => $m->where('user_id', $user->id)))
                ->get();
            foreach ($mine as $trip) {
                if (! $trip->members()->where('user_id', '!=', $user->id)->exists()) {
                    $trip->delete();

                    continue;
                }
                if ($trip->owner_user_id === $user->id) {
                    $trip->update(['owner_user_id' => self::successor($trip->id, $user)]);
                }
                AuditLog::record('account.deleted', null, null, $trip->id);
            }

            $profiles = Traveler::query()
                ->where(fn ($q) => $q->where('owner_user_id', $user->id)->orWhere('linked_user_id', $user->id))
                ->get();
            foreach ($profiles as $t) {
                self::release($t, $user);
            }

            TripInvite::query()->where('email', $user->email)->whereNull('accepted_at')->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $user->delete();
        });
    }

    private static function release(Traveler $t, User $user): void
    {
        $isSelf = $t->linked_user_id === $user->id;
        if (! self::inUse($t->id)) {
            $t->delete();

            return;
        }

        // Someone else with their own login: the profile is theirs.
        if (! $isSelf && $t->linked_user_id) {
            $t->update(['owner_user_id' => $t->linked_user_id]);

            return;
        }

        $tripId = DB::table('trip_travelers')->where('traveler_id', $t->id)->value('trip_id')
            ?? DB::table('expenses')->where('paid_by_traveler_id', $t->id)->value('trip_id');
        $owner = $tripId ? self::successor($tripId, $user) : null;
        if (! $owner) {
            $t->delete();

            return;
        }

        $changes = ['owner_user_id' => $owner, 'passport_number' => null, 'medical_notes' => null];
        if ($isSelf) {
            $changes += [
                'linked_user_id' => null,
                'full_name' => 'Former traveler',
                'email' => null,
                'date_of_birth' => null,
                'gender' => null,
                'nationality' => null,
                'home_city' => null,
                'home_airport' => null,
                'passport_expiry' => null,
                'interests' => [],
                'payment_handles' => null,
                'health_consent_at' => null,
                'health_consent_by' => null,
            ];
            $t->requirements()->delete();
        }
        $t->update($changes);
    }

    /** Is the profile still needed by a trip: on it, or in its expenses or payments? */
    private static function inUse(int $id): bool
    {
        return DB::table('trip_travelers')->where('traveler_id', $id)->exists()
            || DB::table('expenses')->where('paid_by_traveler_id', $id)->exists()
            || DB::table('expense_shares')->where('traveler_id', $id)->orWhere('charged_to_traveler_id', $id)->exists()
            || DB::table('settlements')->where('from_traveler_id', $id)->orWhere('to_traveler_id', $id)->exists();
    }

    /** Who takes over: the longest-standing other Trip Admin, else the longest-standing other member. */
    private static function successor(int $tripId, User $user): ?int
    {
        $others = TripMember::query()->where('trip_id', $tripId)->where('user_id', '!=', $user->id);

        return (clone $others)->where('role', 'trip_admin')->orderBy('id')->value('user_id')
            ?? $others->orderBy('id')->value('user_id');
    }
}
