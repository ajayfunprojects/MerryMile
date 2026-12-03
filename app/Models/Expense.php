<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Expense extends Model
{
    /** What an expense was for. Keys are stored; labels are shown (and matched when importing). */
    public const CATEGORIES = [
        'flights' => 'Flights',
        'stay' => 'Stay',
        'food' => 'Food & drinks',
        'transport' => 'Local transport',
        'activities' => 'Activities & tickets',
        'shopping' => 'Shopping',
        'fees' => 'Fees & visas',
        'tips' => 'Tips',
        'other' => 'Other',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'spent_on' => 'date'];
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function payer(): BelongsTo
    {
        return $this->belongsTo(Traveler::class, 'paid_by_traveler_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function shares(): HasMany
    {
        return $this->hasMany(ExpenseShare::class);
    }
}
