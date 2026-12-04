<?php

namespace App\Http\Controllers;

use App\Models\BookingClick;
use App\Models\Stay;
use App\Services\Pricing\Stay22;
use App\Support\TripAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/** Opens a hotel booking site for a stay, after checking access and counting the click. */
class BookingLinkController extends Controller
{
    public function stay(Request $request, Stay $stay): RedirectResponse
    {
        TripAccess::for($stay->trip, $request->user())->abortUnless('book-links');
        $site = in_array($request->query('site'), Stay22::sites(), true) ? $request->query('site') : Stay22::sites()[0];
        $source = in_array($request->query('from'), Stay22::SOURCES, true) ? $request->query('from') : 'stay_card';

        BookingClick::create(['trip_id' => $stay->trip_id, 'stay_id' => $stay->id, 'site' => $site, 'source' => $source]);

        return redirect()->away(Stay22::url($site, Stay22::search($stay), $source));
    }
}
