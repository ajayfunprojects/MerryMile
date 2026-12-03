<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Counts clicks on hotel booking links, per trip, site and place in the app. No user is recorded. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('booking_clicks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stay_id')->nullable()->constrained()->nullOnDelete();
            $table->string('site', 20); // roam | booking | expedia | vrbo
            $table->string('source', 30); // stay_card | home | overview
            $table->timestamp('created_at')->useCurrent();
            $table->index(['trip_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_clicks');
    }
};
