<?php

namespace App\Support;

use App\Models\ActivityReview;
use App\Models\ChatMessage;
use App\Models\Poll;
use App\Models\Traveler;
use App\Models\Trip;
use App\Models\User;
use App\Services\Pricing\Stay22;

/**
 * Shapes a trip for the React pages. Everything a role may not see is removed here,
 * on the server, so hidden data never reaches the browser.
 */
class TripPresenter
{
    public static function load(Trip $trip): Trip
    {
        return $trip->loadMissing([
            'members.user.selfTraveler',
            'tripTravelers.traveler.requirements',
            'tripTravelers.traveler.guardians',
            'destinations',
            'days.activities',
            'stays',
            'legs',
            'messages.user.selfTraveler',
            'messages.traveler',
            'polls.votes',
            'invites',
            'tickets',
        ]);
    }

    public static function present(Trip $trip, User $user): array
    {
        self::load($trip);
        $access = TripAccess::for($trip, $user);
        $personal = $access->canSeePersonalData();
        $money = $access->canMoney();
        $self = $user->selfTraveler;

        $memberByUser = $trip->members->keyBy('user_id');
        $travelerUserIds = [];

        $travelers = $trip->tripTravelers->sortBy('id')->values()->map(function ($tt) use ($trip, $personal, $memberByUser, $access, $self, &$travelerUserIds) {
            $t = $tt->traveler;
            $member = $t->linked_user_id ? $memberByUser->get($t->linked_user_id) : null;
            if ($member) {
                $travelerUserIds[] = $t->linked_user_id;
            }
            $base = [
                'id' => $t->id,
                'key' => 't'.$t->id,
                'name' => $t->full_name,
                'first' => $t->firstName(),
                'isSelf' => $self && $self->id === $t->id,
                'isMinor' => $t->isMinor(),
                'member' => $member ? ['id' => $member->id, 'role' => $member->role, 'addons' => $member->addons ?? []] : null,
                'hasLogin' => (bool) $t->linked_user_id,
            ];
            // Only Trip Admins send invites, so only they see the email saved for a traveler without a login.
            if ($access->isAdminRole() && ! $t->linked_user_id) {
                $base['email'] = $t->email;
            }
            if (! $personal) {
                return $base;
            }

            return $base + [
                'age' => $t->age(),
                'gender' => $t->gender,
                'nat' => $t->nationality,
                'guardians' => $t->guardians->map(fn ($g) => $g->firstName())->all(),
                'guardianIds' => $t->guardians->pluck('id')->all(),
                'diet' => $t->requirements->where('category', 'diet')->pluck('label')->values()->all(),
                'interests' => $t->interests ?? [],
                'passportExpiry' => $t->passport_expiry?->toDateString(),
                'flights' => [
                    'arr' => $tt->arrival_flight ? ['no' => $tt->arrival_flight, 'time' => $tt->arrival_time, 'date' => ($tt->arrival_date ?? $trip->start_date)->toDateString()] : null,
                    'dep' => $tt->departure_flight ? ['no' => $tt->departure_flight, 'time' => $tt->departure_time, 'date' => ($tt->departure_date ?? $trip->end_date)->toDateString()] : null,
                ],
                'deadlineOverride' => $tt->arrival_deadline_override,
                'canEditFlights' => $access->canEditFlightsOf($t->id),
            ];
        })->all();

        // Members who are not on the trip as travelers (for example a Viewer).
        $otherMembers = $trip->members->reject(fn ($m) => in_array($m->user_id, $travelerUserIds, true))->values()->map(fn ($m) => [
            'id' => $m->id,
            'name' => $m->user->name,
            'key' => 'u'.$m->user_id,
            'role' => $m->role,
            'addons' => $m->addons ?? [],
            'isMe' => $m->user_id === $user->id,
        ])->all();

        // "What travelers say", already looked up for the trip's suggested activities (shared, no personal data).
        $placeOf = fn ($d) => (string) ($d->stay_label ?: $d->title ?: implode(', ', $trip->destinationLabels()));
        $reviewKey = [];
        foreach ($trip->days as $d) {
            foreach ($d->activities as $a) {
                if ($a->origin === 'ai') {
                    $reviewKey[$a->id] = ActivityReview::keyFor($a->title, $placeOf($d));
                }
            }
        }
        $reviews = $reviewKey ? ActivityReview::whereIn('cache_key', array_unique($reviewKey))->where('expires_at', '>', now())->get()->keyBy('cache_key') : collect();
        $reviewFor = function ($a) use ($reviewKey, $reviews) {
            $r = isset($reviewKey[$a->id]) ? $reviews->get($reviewKey[$a->id]) : null;

            return $r ? ['summary' => $r->summary, 'points' => $r->points, 'sample' => $r->sample, 'checked' => $r->updated_at->toDateString()] : null;
        };

        $days = $trip->days->map(fn ($d) => [
            'id' => $d->id,
            'n' => $d->day_number,
            'date' => $d->date->toDateString(),
            'title' => $d->title,
            'stay' => $d->stay_label,
            'items' => $d->activities->map(fn ($a) => [
                'id' => $a->id,
                'text' => $a->title,
                'status' => $a->status,
                'interest' => $a->interest,
                'fixed' => $a->fixed_time,
                'warn' => $a->warning,
                'origin' => $a->origin,
                'why' => $a->why,
                'gem' => (bool) $a->gem,
                'reviews' => $reviewFor($a),
                // Booking details follow the same rules as stays: references for travelers, costs for money people.
                'conf' => $personal ? $a->confirmation : null,
                'hasActual' => $a->actual_cost !== null,
                'actual' => $money && $a->actual_cost !== null ? (float) $a->actual_cost : null,
            ])->values()->all(),
        ])->values()->all();

        $stays = $trip->stays->map(fn ($s) => [
            'id' => $s->id,
            'city' => $s->city,
            'name' => $s->name,
            'kind' => $s->kind,
            'from' => $s->check_in->toDateString(),
            'to' => $s->check_out->toDateString(),
            'status' => $s->status,
            'conf' => $personal ? $s->confirmation : null,
            'rooms' => $s->rooms,
            'assign' => $personal ? (object) ($s->room_assignments ?? []) : (object) [],
            'hasActual' => $s->actual_cost !== null,
            'actual' => $money && $s->actual_cost !== null ? (float) $s->actual_cost : null,
            'lat' => $s->lat !== null ? (float) $s->lat : null,
            'lng' => $s->lng !== null ? (float) $s->lng : null,
        ])->values()->all();
        // Hotel booking links (Stay22): the sites to offer, and how many guests each unbooked stay is for.
        $book = null;
        if ($access->canBookLinks()) {
            $book = ['sites' => Stay22::sites(), 'guests' => []];
            foreach ($trip->stays->where('status', '!=', 'booked') as $s) {
                $q = Stay22::search($s);
                $book['guests'][$s->id] = ['adults' => $q['adults'], 'children' => count($q['childAges'])];
            }
            $book['guests'] = (object) $book['guests'];
        }

        $legs = $trip->legs->map(fn ($l) => [
            'id' => $l->id,
            'from' => $l->from_place,
            'to' => $l->to_place,
            'date' => $l->date->toDateString(),
            'mode' => $l->mode,
            'dur' => $l->duration,
            'hasActual' => $l->actual_cost !== null,
            'actual' => $money && $l->actual_cost !== null ? (float) $l->actual_cost : null,
        ])->values()->all();

        $chat = $trip->messages->map(fn (ChatMessage $m) => self::message($m, $user))->values()->all();

        $openPoll = $trip->polls->last();
        $decisions = $trip->polls->where('status', 'applied')->map(fn (Poll $p) => ['id' => $p->id, 'q' => $p->question, 'win' => $p->result])->values()->all();

        // Forwarded tickets are visible only to the sender and Trip Admins.
        $canSeeTicket = fn ($tk) => $access->isAdminRole() || $tk->sender_user_id === $user->id;
        $tickets = $trip->tickets->filter($canSeeTicket);

        return [
            'id' => $trip->id,
            'name' => $trip->name,
            'start' => $trip->start_date->toDateString(),
            'end' => $trip->end_date->toDateString(),
            'flexible' => $trip->dates_flexible,
            'status' => $trip->status,
            'archived' => $trip->isArchived(),
            'dests' => $trip->destinationLabels(),
            'types' => $trip->trip_types ?? [],
            'interests' => $trip->interests ?? [],
            'deadline' => $trip->arrival_deadline,
            'inbox' => $trip->inboxAddress(),
            'travelers' => $travelers,
            'otherMembers' => $otherMembers,
            'days' => $days,
            'stays' => $stays,
            'book' => $book,
            'legs' => $legs,
            'chat' => $chat,
            'poll' => $openPoll ? self::poll($openPoll, $trip, $user) : null,
            'decisions' => $decisions,
            'pending' => $tickets->where('status', 'pending')->map(fn ($tk) => ['id' => $tk->id, 'kind' => $tk->kind, 'text' => $tk->summary, 'sender' => $tk->sender_name])->values()->all(),
            'docs' => $tickets->where('status', 'added')->map(fn ($tk) => ['id' => $tk->id, 'kind' => $tk->kind, 'text' => $tk->summary])->values()->all(),
            'invites' => $access->isAdminRole() ? $trip->invites->whereNull('accepted_at')->where('expires_at', '>', now())->map(fn ($i) => [
                'id' => $i->id,
                'travelerId' => $i->traveler_id,
                'email' => $i->email,
                'role' => $i->role,
                'addons' => $i->addons ?? [],
                'link' => url('/invites/'.$i->token),
            ])->values()->all() : [],
            'money' => $access->canSeeExpenses() ? self::expenses($trip, $access, $user) : null,
            'me' => [
                'userId' => $user->id,
                'travelerId' => $self?->id,
                'key' => $self ? 't'.$self->id : 'u'.$user->id,
                'role' => $access->role(),
            ],
            'can' => $access->toArray(),
        ];
    }

    /**
     * Shared expenses, balances and settle-up (dev plan 4f). Amounts are in cents.
     * Viewers never get this: the caller sends null instead.
     */
    public static function expenses(Trip $trip, TripAccess $access, User $user): array
    {
        $trip->loadMissing(['expenses.shares', 'settlements']);
        $balances = Expenses::balances($trip);
        $names = $balances->pluck('first', 'id')->all()
            + $trip->tripTravelers->mapWithKeys(fn ($tt) => [$tt->traveler_id => $tt->traveler->firstName()])->all();
        $name = fn ($id) => $names[$id] ?? 'Former traveler';
        $billing = Expenses::billing($trip);
        $self = $access->selfTravelerId();

        $units = Expenses::familyBalances($trip);
        // "Pay with…" options: only the person who has to pay (or someone in their family) sees the
        // recipient's payment details, and only for that payment.
        $payerSide = $self ? [$self] : [];
        foreach (Expenses::families($trip) as $f) {
            if ($self && in_array($self, $f['adults'], true) && $f['lead']) {
                $payerSide[] = $f['lead'];
            }
        }
        $handles = Traveler::whereIn('id', Expenses::adults($trip))->pluck('payment_handles', 'id')->all();
        $payNote = 'Merrymile · '.$trip->name;
        $payOptions = fn (array $t) => in_array($t['from'], $payerSide, true) && $access->canAddExpense()
            ? PaymentHandles::options(is_array($handles[$t['to']] ?? null) ? $handles[$t['to']] : json_decode((string) ($handles[$t['to']] ?? ''), true), $t['amount'], $payNote)
            : [];
        $unitName = $units->pluck('name', 'key')->all();

        return [
            'currency' => 'USD',
            'me' => $self,
            'canSettle' => $access->canMoney(),
            'canFamilies' => $access->canManageFamilies(),
            'settleBy' => $trip->settle_by ?? 'person',
            'families' => array_values(array_map(fn ($f) => [
                'id' => $f['id'],
                'name' => $f['name'],
                'lead' => $f['lead'],
                'adults' => array_map(fn ($id) => ['id' => $id, 'name' => $name($id)], $f['adults']),
                'kids' => array_map($name, $f['kids']),
            ], Expenses::families($trip))),
            'familyBalances' => $units->map(fn ($u) => $u + ['leadName' => $name($u['lead'])])->all(),
            'familyTransfers' => array_map(fn ($t) => $t + [
                'fromName' => $unitName[$t['fromUnit']] ?? $name($t['from']),
                'toName' => $unitName[$t['toUnit']] ?? $name($t['to']),
                'fromLead' => $name($t['from']),
                'toLead' => $name($t['to']),
                'canMark' => $access->canMarkPayment($t['from'], $t['to']),
                'pay' => $payOptions($t),
            ], Expenses::familyTransfers($units)),
            'expenses' => $trip->expenses->map(fn ($e) => [
                'id' => $e->id,
                'title' => $e->title,
                'category' => $e->category,
                'amount' => Expenses::cents($e->amount),
                'date' => $e->spent_on->toDateString(),
                'paidBy' => $e->paid_by_traveler_id,
                'paidByName' => $name($e->paid_by_traveler_id),
                'split' => $e->split_type,
                'note' => $e->note,
                'shares' => $e->shares->sortBy('id')->map(fn ($s) => [
                    'id' => $s->traveler_id,
                    'name' => $name($s->traveler_id),
                    'amount' => Expenses::cents($s->amount),
                    'chargedTo' => $s->charged_to_traveler_id,
                ])->values()->all(),
                'canManage' => $access->canManageExpense($e),
            ])->values()->all(),
            'balances' => $balances->all(),
            'transfers' => array_map(fn ($t) => $t + [
                'fromName' => $name($t['from']),
                'toName' => $name($t['to']),
                'canMark' => $access->canMarkPayment($t['from'], $t['to']),
                'pay' => $payOptions($t),
            ], Expenses::transfers($balances)),
            // Prompt people who are owed money to add how they can be paid.
            'myPayDetails' => $self ? ! empty(Traveler::find($self)?->payment_handles) : null,
            'payments' => $trip->settlements->map(fn ($p) => [
                'id' => $p->id,
                'from' => $p->from_traveler_id,
                'to' => $p->to_traveler_id,
                'fromName' => $name($p->from_traveler_id),
                'toName' => $name($p->to_traveler_id),
                'amount' => Expenses::cents($p->amount),
                'at' => $p->paid_at->toIso8601String(),
            ])->values()->all(),
            // Children and the adult their shares go to (changeable by Treasurer and Admin).
            'billing' => collect($billing)->filter(fn ($payer, $tid) => $payer !== $tid)->map(fn ($payer, $tid) => [
                'id' => $tid,
                'name' => $name($tid),
                'adult' => $payer,
            ])->values()->all(),
            'adults' => collect($billing)->filter(fn ($payer, $tid) => $payer === $tid)->keys()->map(fn ($id) => ['id' => $id, 'name' => $name($id)])->values()->all(),
        ];
    }

    public static function message(ChatMessage $m, User $viewer): array
    {
        if ($m->is_system) {
            return ['id' => $m->id, 'sys' => true, 'text' => $m->body];
        }
        $author = self::author($m);

        return [
            'id' => $m->id,
            'sys' => false,
            'who' => $author,
            'mine' => $m->user_id !== null && $m->user_id === $viewer->id,
            'text' => $m->body,
            'att' => $m->attachment,
            'at' => $m->created_at?->toIso8601String(),
            'react' => (object) collect($m->reactions ?? [])->map(fn ($ids) => [
                'n' => count($ids),
                'mine' => in_array($viewer->id, $ids, true),
            ])->all(),
        ];
    }

    private static function author(ChatMessage $m): array
    {
        if ($m->user) {
            $t = $m->user->selfTraveler;

            return ['key' => $t ? 't'.$t->id : 'u'.$m->user_id, 'name' => $m->user->name];
        }
        if ($m->traveler) {
            return ['key' => 't'.$m->traveler_id, 'name' => $m->traveler->full_name];
        }

        return ['key' => 'x0', 'name' => 'Former member'];
    }

    public static function poll(Poll $p, Trip $trip, User $viewer): array
    {
        $members = $trip->members->keyBy('user_id');

        return [
            'id' => $p->id,
            'q' => $p->question,
            'opts' => $p->options,
            'att' => $p->attachment,
            'applied' => $p->status === 'applied',
            'result' => $p->result,
            'myVote' => optional($p->votes->firstWhere('user_id', $viewer->id))->option_index,
            'votes' => $p->votes->map(function ($v) use ($members) {
                $u = $members->get($v->user_id)?->user;
                $t = $u?->selfTraveler;

                return ['option' => $v->option_index, 'key' => $t ? 't'.$t->id : 'u'.$v->user_id, 'name' => $u?->name ?? 'Former member'];
            })->values()->all(),
        ];
    }

    /** A saved traveler, as shown on the roster and in the new-trip wizard. */
    public static function rosterEntry(Traveler $t, User $viewer): array
    {
        return [
            'id' => $t->id,
            'key' => 't'.$t->id,
            'name' => $t->full_name,
            'first' => $t->firstName(),
            'age' => $t->age(),
            'nat' => $t->nationality,
            'isMinor' => $t->isMinor(),
            'isSelf' => $t->linked_user_id === $viewer->id,
            'hasLogin' => (bool) $t->linked_user_id,
            'diet' => $t->requirements->where('category', 'diet')->pluck('label')->values()->all(),
            'interests' => $t->interests ?? [],
            'guardianIds' => $t->guardians->pluck('id')->all(),
            'guardians' => $t->guardians->map(fn ($g) => $g->firstName())->all(),
        ];
    }
}
