<?php

namespace App\Http\Controllers;

use App\Support\AccountDeletion;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class AccountController extends Controller
{
    public function show(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('account', [
            'account' => [
                'name' => $user->name,
                'email' => $user->email,
                'provider' => $user->auth_provider,
                'hasPassword' => $user->password !== null,
                'notifyEmail' => $user->notify_email,
                'travelerId' => $user->selfTraveler?->id,
            ],
            // Shared trips where this person is the only Trip Admin: they must hand over before deleting.
            'deleteBlockers' => AccountDeletion::blockers($user)->map(fn ($t) => ['id' => $t->id, 'name' => $t->name])->values(),
        ]);
    }

    public function appearance(Request $request): RedirectResponse
    {
        $request->user()->update($request->validate([
            'theme_pref' => 'sometimes|in:auto,light,dark',
            'palette' => 'sometimes|in:dusk,forest,berry,lagoon',
        ]));

        return back();
    }

    public function profile(Request $request): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'email' => ['required', 'email', 'lowercase', 'max:255', Rule::unique('users')->ignore($user->id)],
        ]);
        $user->update($data);

        return back()->with('toast', 'Account updated.');
    }

    public function password(Request $request): RedirectResponse
    {
        $user = $request->user();
        $request->validate([
            'current_password' => $user->password ? 'required|current_password' : 'nullable',
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);
        $user->update(['password' => $request->password]);

        return back()->with('toast', 'Password saved.');
    }

    public function notifications(Request $request): RedirectResponse
    {
        $request->user()->update($request->validate(['notify_email' => 'required|boolean']));

        return back()->with('toast', 'Notification settings saved.');
    }

    /** Delete my account: see AccountDeletion for what happens to shared trips. */
    public function destroy(Request $request): RedirectResponse
    {
        $user = $request->user();
        $request->validate([
            'confirm' => ['required', 'string', Rule::in(['DELETE'])],
            'password' => $user->password ? 'required|current_password' : 'nullable',
        ], ['confirm.in' => 'Type DELETE in capital letters to confirm.', 'confirm.required' => 'Type DELETE in capital letters to confirm.']);

        if (AccountDeletion::blockers($user)->isNotEmpty()) {
            return back()->with('toast', 'Make someone else Trip Admin of your shared trips first.');
        }

        // Sign out first: signing out saves the user (new remember token), which would bring a deleted row back.
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        AccountDeletion::delete($user);

        return redirect('/login')->with('toast', 'Your account has been deleted.');
    }
}
