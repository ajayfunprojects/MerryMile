<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Explicit consent for health details (allergies, mobility and medical needs, medical notes): when it was
 * given and by whom (the person, or the adult who manages their profile). GDPR Article 9.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('travelers', function (Blueprint $table) {
            $table->timestamp('health_consent_at')->nullable()->after('medical_notes');
            $table->foreignId('health_consent_by')->nullable()->after('health_consent_at')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('travelers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('health_consent_by');
            $table->dropColumn('health_consent_at');
        });
    }
};
