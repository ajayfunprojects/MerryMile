<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Day ideas and traveler reviews (dev plan section 6, Activities).
 *
 * - activities.why: the AI's one-line reason for a suggestion.
 * - activities.gem: the day's "hidden gem", an unusual experience rather than a well-known sight.
 * - activity_reviews: what travelers say about an activity, found on the web and quoted with
 *   links to the source. Keyed by activity title and place only (no trip or person), so one
 *   lookup serves every trip that has the same activity. Expires after 30 days.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            $table->text('why')->nullable();
            $table->boolean('gem')->default(false);
        });

        Schema::create('activity_reviews', function (Blueprint $table) {
            $table->id();
            $table->string('cache_key', 64)->unique();
            $table->string('title');
            $table->string('place');
            $table->text('summary')->nullable();
            $table->json('points'); // [{tone: good|mixed|tip, text, quotes: [{text, url, source}]}]
            $table->boolean('sample')->default(false);
            $table->foreignId('ai_run_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('expires_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_reviews');
        Schema::table('activities', function (Blueprint $table) {
            $table->dropColumn(['why', 'gem']);
        });
    }
};
