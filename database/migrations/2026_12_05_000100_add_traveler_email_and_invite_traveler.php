<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Invite a traveler who has no login yet: their email is kept on the traveler profile (Trip Admins only see it),
 * and the invite remembers which traveler it is for so accepting links that profile instead of adding a duplicate.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('travelers', function (Blueprint $table) {
            $table->string('email')->nullable()->after('full_name');
        });
        Schema::table('trip_invites', function (Blueprint $table) {
            $table->foreignId('traveler_id')->nullable()->after('trip_id')->constrained('travelers')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('trip_invites', function (Blueprint $table) {
            $table->dropConstrainedForeignId('traveler_id');
        });
        Schema::table('travelers', function (Blueprint $table) {
            $table->dropColumn('email');
        });
    }
};
