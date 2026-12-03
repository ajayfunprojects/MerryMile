<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * How a traveler can be paid back when settling up: Venmo, PayPal, Zelle, Cash App, Revolut, Wise.
 * Saved on the traveler (reused on every trip) and shown only to people who owe them money.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('travelers', function (Blueprint $table) {
            $table->json('payment_handles')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('travelers', function (Blueprint $table) {
            $table->dropColumn('payment_handles');
        });
    }
};
