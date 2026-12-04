<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

it('shows the public home page to visitors and sends signed-in people to their trips', function () {
    $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->component('welcome'));
    $this->actingAs(User::factory()->create())->get('/')->assertRedirect('/trips');
});

it('shows the privacy policy and terms to everyone', function () {
    $this->get('/privacy')->assertOk()->assertInertia(fn (Assert $p) => $p->component('legal/privacy'));
    $this->get('/terms')->assertOk()->assertInertia(fn (Assert $p) => $p->component('legal/terms'));
    $this->actingAs(User::factory()->create())->get('/privacy')->assertOk();
    $this->actingAs(User::factory()->create())->get('/terms')->assertOk();
});
