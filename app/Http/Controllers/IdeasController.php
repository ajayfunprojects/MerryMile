<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\ActivityReview;
use App\Models\AiRun;
use App\Models\Trip;
use App\Services\Ai\AiException;
use App\Services\Ai\DayIdeas;
use App\Services\Ai\TravelerReviews;
use App\Support\TripAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/** "Ideas for each day" and "What travelers say" (dev plan section 6, Activities). */
class IdeasController extends Controller
{
    /** Ideas for one day (day_id) or for every day that still needs them. Planners and Trip Admins. */
    public function ideas(Request $request, Trip $trip, DayIdeas $ideas): RedirectResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('edit');
        $data = $request->validate(['day_id' => 'nullable|integer']);
        $trip->load('days.activities');

        $days = DayIdeas::daysNeedingIdeas($trip);
        if (isset($data['day_id'])) {
            $day = $trip->days->firstWhere('id', $data['day_id']) ?? abort(404);
            $days = $days->where('id', $day->id)->values();
            if ($days->isEmpty()) {
                return back()->with('toast', 'Day '.$day->day_number.' already has ideas and a hidden gem.');
            }
        } elseif ($days->isEmpty()) {
            return back()->with('toast', 'Every day already has ideas and a hidden gem.');
        }

        if ($limited = $this->overLimit($request, DayIdeas::TASK, 'ideas_daily_limit')) {
            return $limited;
        }
        try {
            $added = $ideas->fill($trip, $days, $request->user()->id);
        } catch (AiException $e) {
            return back()->with('toast', $e->getMessage());
        }

        $rest = $days->count() - DayIdeas::MAX_DAYS_PER_CALL;
        $toast = match (true) {
            $added === 0 => 'No new ideas this time. Try again in a moment.',
            $rest > 0 => "Added {$added} ideas to review. Tap again for the remaining {$rest} days.",
            default => "Added {$added} ideas to review.",
        };

        return back()->with('toast', $toast);
    }

    /** Look up what travelers say about an activity. Anyone on the trip but Viewers. */
    public function reviews(Request $request, Activity $activity, TravelerReviews $reviews): RedirectResponse
    {
        $trip = $activity->day->trip;
        TripAccess::for($trip, $request->user())->abortUnless('reviews');
        // Only activities the AI suggested: their titles hold no personal details, so they can go to the AI.
        abort_unless($activity->origin === 'ai', 422, 'Reviews are available for suggested activities.');

        $title = trim(str_replace(' (sample suggestion)', '', $activity->title));
        $cached = ActivityReview::current($title, TravelerReviews::placeFor($activity));
        if (! $cached && ($limited = $this->overLimit($request, TravelerReviews::TASK, 'reviews_daily_limit'))) {
            return $limited;
        }
        try {
            $review = $cached ?? $reviews->lookup($activity, $request->user()->id);
        } catch (AiException $e) {
            return back()->with('toast', $e->getMessage());
        }

        return $review->points ? back() : back()->with('toast', 'No traveler reviews found for this one yet.');
    }

    private function overLimit(Request $request, string $task, string $key): ?RedirectResponse
    {
        if (! config('merrymile.ai.enabled')) {
            return null;
        }
        $today = AiRun::where('user_id', $request->user()->id)->where('task', $task)->where('from_cache', false)
            ->where('created_at', '>=', now()->subDay())->count();

        return $today >= config('merrymile.ai.'.$key)
            ? back()->with('toast', 'You have reached today’s limit for this. Try again tomorrow.')
            : null;
    }
}
