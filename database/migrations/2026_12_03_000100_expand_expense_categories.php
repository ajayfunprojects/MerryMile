<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Expense categories grow from 5 to 9: flights, stay, food, transport (local), activities,
 * shopping, fees (and visas), tips, other. Only "activity" is renamed; the rest keep their keys.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('expenses')->where('category', 'activity')->update(['category' => 'activities']);
    }

    public function down(): void
    {
        DB::table('expenses')->where('category', 'activities')->update(['category' => 'activity']);
        DB::table('expenses')->whereIn('category', ['flights', 'shopping', 'fees', 'tips'])->update(['category' => 'other']);
    }
};
