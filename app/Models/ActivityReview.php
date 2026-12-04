<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** What travelers say about an activity at a place. Shared by every trip; holds no personal data. */
class ActivityReview extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['points' => 'array', 'sample' => 'boolean', 'expires_at' => 'datetime'];
    }

    public static function keyFor(string $title, string $place): string
    {
        $norm = fn (string $s) => preg_replace('/\s+/', ' ', mb_strtolower(trim(str_replace(' (sample suggestion)', '', $s))));

        // v2: lookups saved before the answer reader was fixed (Dec 2026) are not reused.
        return hash('sha256', 'v2|'.$norm($title).'|'.$norm($place));
    }

    /** A fresh lookup for this activity and place, if there is one. */
    public static function current(string $title, string $place): ?self
    {
        return self::where('cache_key', self::keyFor($title, $place))->where('expires_at', '>', now())->first();
    }
}
