<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Trip;
use App\Support\Roster;
use App\Support\Samples;
use App\Support\SampleTrip;
use App\Support\TripAccess;
use App\Support\TripBuilder;
use App\Support\TripDates;
use App\Support\TripPresenter;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TripController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $trips = Trip::whereHas('members', fn ($q) => $q->where('user_id', $user->id))
            ->orderBy('start_date')
            ->get();

        return Inertia::render('trips/index', [
            'trips' => $trips->map(fn (Trip $t) => TripPresenter::present($t, $user))->values(),
        ]);
    }

    public function create(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('trips/create', [
            'roster' => Roster::for($user)->map(fn ($t) => TripPresenter::rosterEntry($t, $user))->values(),
            'tripTypes' => Samples::TRIP_TYPES,
            'interests' => Samples::INTERESTS,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => 'required_without:plan_run_id|nullable|string|max:120',
            'start' => 'required|date',
            'end' => 'required_without:plan_run_id|nullable|date|after_or_equal:start',
            'flexible' => 'boolean',
            'types' => 'array',
            'types.*' => 'string|max:60',
            'interests' => 'array',
            'interests.*' => 'string|max:60',
            'dests' => 'required_without:plan_run_id|array',
            'dests.*' => 'string|max:120',
            'travelers' => 'array',
            'travelers.*' => 'integer',
            // From the AI planning step: which stops (or alternatives) to keep, nights, and chosen activities.
            'plan_run_id' => 'nullable|integer',
            'plan' => 'required_with:plan_run_id|array|max:20',
            'plan.*.key' => ['required', 'string', 'regex:/^\d{1,2}(\.[01])?$/'],
            'plan.*.nights' => 'required|integer|min:1|max:30',
            'plan.*.picks' => 'array|max:3',
            'plan.*.picks.*' => 'integer|min:0|max:2',
        ], [
            'dests.required_without' => 'Pick at least one region or city.',
            'name.required_without' => 'Give the trip a name.',
            'end.after_or_equal' => 'The end date comes before the start date.',
        ]);
        $data['travelers'] ??= [];
        $trip = TripBuilder::create($request->user(), $data);

        return redirect("/trips/{$trip->id}")->with('toast', 'Trip created. You are the Trip Admin.');
    }

    public function show(Request $request, Trip $trip): Response
    {
        $user = $request->user();
        $access = TripAccess::for($trip, $user)->abortUnless('view');

        return Inertia::render('trips/show', [
            'trip' => TripPresenter::present($trip, $user),
            // Admins can add saved travelers (such as children without a login) to the trip.
            'roster' => $access->canAdmin() ? Roster::for($user)->map(fn ($t) => TripPresenter::rosterEntry($t, $user))->values() : [],
            'tab' => $request->query('tab', 'overview'),
            'needs' => Samples::NEEDS,
        ]);
    }

    /** Rename a trip (trip Settings). Trip Admins only, and not while archived. */
    public function update(Request $request, Trip $trip): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('admin');
        $data = $request->validate(['name' => 'required|string|max:120']);
        $trip->update(['name' => trim($data['name'])]);

        return back()->with('toast', 'Trip renamed.');
    }

    /**
     * Change a trip's dates and places (trip Settings). Trip Admins only. Moving the trip moves
     * the plan with it; making it shorter removes what falls off the end, but only once confirmed.
     */
    public function updateDates(Request $request, Trip $trip): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('admin');
        $data = $request->validate([
            'start' => 'required|date_format:Y-m-d',
            'nights' => 'required|integer|min:1|max:'.(TripBuilder::MAX_DAYS - 1),
            'dests' => 'required|array|min:1|max:12',
            'dests.*' => 'required|string|max:120',
            'confirm' => 'boolean',
        ], ['dests.required' => 'Keep at least one place.', 'dests.min' => 'Keep at least one place.']);

        $start = CarbonImmutable::parse($data['start']);
        $end = $start->addDays((int) $data['nights']);
        $oldStart = CarbonImmutable::parse($trip->start_date);
        $today = CarbonImmutable::today();
        if (! $start->equalTo($oldStart) && $oldStart->lte($today)) {
            throw ValidationException::withMessages(['start' => 'This trip has started, so its start date can’t move. You can still change its length.']);
        }
        if ($end->lt($today) && ! $end->equalTo(CarbonImmutable::parse($trip->end_date))) {
            throw ValidationException::withMessages(['start' => 'The new end date is in the past.']);
        }

        $loss = TripDates::describe(TripDates::impact($trip, $start, $end));
        if ($loss && ! ($data['confirm'] ?? false)) {
            throw ValidationException::withMessages(['start' => $loss.' Confirm to go ahead.']);
        }

        $datesChanged = ! $start->equalTo($oldStart) || ! $end->equalTo(CarbonImmutable::parse($trip->end_date));
        $dests = array_values(array_unique(array_map('trim', $data['dests'])));
        $placesChanged = $dests !== $trip->destinationLabels();

        DB::transaction(function () use ($trip, $start, $end, $datesChanged, $placesChanged, $dests) {
            if ($datesChanged) {
                TripDates::apply($trip, $start, $end);
            }
            if ($placesChanged) {
                $trip->destinations()->delete();
                foreach ($dests as $label) {
                    [$country, $region] = array_pad(explode(': ', $label, 2), 2, null);
                    $trip->destinations()->create(['country' => $country, 'region' => $region]);
                }
            }
        });

        if ($datesChanged) {
            $who = $request->user()->name;
            $trip->messages()->create(['is_system' => true, 'body' => "{$who} changed the trip dates to {$start->format('M j')} – {$end->format('M j, Y')}. Flights were not moved: check yours still fit."]);
            AuditLog::record('trip.dates_changed', $request->user(), $trip, $trip->id, ['start' => $start->toDateString(), 'end' => $end->toDateString()]);
        }

        return back()->with('toast', match (true) {
            $datesChanged && $placesChanged => 'Dates and places updated.',
            $datesChanged => 'Dates updated. The plan moved with them.',
            $placesChanged => 'Places updated.',
            default => 'Nothing changed.',
        });
    }

    public function archive(Request $request, Trip $trip): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('admin');
        $trip->update(['status' => 'archived', 'archived_at' => now()]);
        AuditLog::record('trip.archived', $request->user(), $trip, $trip->id);

        return back()->with('toast', 'Trip archived. It is now read-only.');
    }

    public function unarchive(Request $request, Trip $trip): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('admin-role');
        $trip->update(['status' => 'planning', 'archived_at' => null]);
        AuditLog::record('trip.reopened', $request->user(), $trip, $trip->id);

        return back()->with('toast', 'Trip reopened.');
    }

    public function destroy(Request $request, Trip $trip): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('admin-role');
        $request->validate(['confirm' => 'required|in:'.$trip->name], ['confirm.in' => 'Type the trip name exactly to delete it.']);
        $trip->delete();

        return redirect('/trips')->with('toast', 'Trip deleted.');
    }

    public function sample(Request $request): RedirectResponse
    {
        $trip = SampleTrip::createFor($request->user());

        return redirect("/trips/{$trip->id}")->with('toast', 'Sample trip added. Explore, edit, or delete it any time.');
    }
}
