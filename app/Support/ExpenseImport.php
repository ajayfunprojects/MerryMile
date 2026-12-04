<?php

namespace App\Support;

use App\Models\Expense;
use App\Models\Trip;
use Illuminate\Support\Carbon;

/**
 * Turns rows from someone's own spreadsheet into expenses. They say which column holds what
 * (Merrymile guesses from the headings); each row is checked and explained before anything is
 * saved. Names are matched to people and families on the trip. Money is handled in cents.
 */
class ExpenseImport
{
    public const FIELDS = ['date', 'item', 'category', 'amount', 'paid_by', 'split', 'notes'];

    // Words that suggest which heading is which field.
    private const HEADINGS = [
        'date' => ['date', 'day', 'when', 'spent on'],
        'item' => ['item', 'description', 'expense', 'what', 'title', 'details', 'name of expense'],
        'category' => ['category', 'type', 'kind', 'group'],
        'amount' => ['amount', 'cost', 'price', 'total', 'usd', 'value', '$', 'spent'],
        'paid_by' => ['paid by', 'payer', 'who paid', 'paid', 'by'],
        'split' => ['split', 'between', 'shared', 'for whom', 'who', 'people', 'covers', 'participants'],
        'notes' => ['notes', 'note', 'comment', 'comments', 'remarks', 'memo'],
    ];

    // Everyday words → category keys (labels and keys match too).
    private const CATEGORY_WORDS = [
        'flights' => ['flight', 'flights', 'airfare', 'air', 'plane', 'airline', 'ticket flight'],
        'stay' => ['stay', 'hotel', 'lodging', 'accommodation', 'airbnb', 'resort', 'room', 'homestay', 'hostel'],
        'food' => ['food', 'meal', 'meals', 'dinner', 'lunch', 'breakfast', 'drinks', 'restaurant', 'snacks', 'groceries', 'cafe', 'coffee'],
        'transport' => ['transport', 'taxi', 'cab', 'uber', 'car', 'bus', 'train', 'ferry', 'fuel', 'petrol', 'parking', 'driver', 'transfer'],
        'activities' => ['activities', 'activity', 'tickets', 'ticket', 'tour', 'safari', 'entry', 'museum', 'park', 'excursion', 'show'],
        'shopping' => ['shopping', 'souvenirs', 'gifts', 'shop'],
        'fees' => ['fees', 'fee', 'visa', 'visas', 'permit', 'permits', 'insurance', 'bank', 'charges'],
        'tips' => ['tips', 'tip', 'gratuity'],
        'other' => ['other', 'misc', 'miscellaneous'],
    ];

    /**
     * Best guess of which column holds which field, from the heading row.
     *
     * @param  string[]  $headings
     * @return array<string, int|null>
     */
    public static function guess(array $headings): array
    {
        $norm = array_map(fn ($h) => trim(mb_strtolower((string) $h)), $headings);
        $out = array_fill_keys(self::FIELDS, null);
        $taken = [];
        // Exact words first, then partial matches, so "Paid by" wins over "Amount paid".
        foreach ([true, false] as $exact) {
            foreach (self::HEADINGS as $field => $words) {
                if ($out[$field] !== null) {
                    continue;
                }
                foreach ($norm as $i => $h) {
                    if (in_array($i, $taken, true) || $h === '') {
                        continue;
                    }
                    $hit = $exact ? in_array($h, $words, true) : (bool) array_filter($words, fn ($w) => strlen($w) > 2 && str_contains($h, $w));
                    if ($hit) {
                        $out[$field] = $i;
                        $taken[] = $i;
                        break;
                    }
                }
            }
        }

        return $out;
    }

    /**
     * Check every row. Each result has the line number, the expense it would make (or null), the
     * problems that stop it, and notes worth a look (e.g. an unknown category saved as Other).
     *
     * @param  array<int, array<int, string>>  $rows  data rows (no heading row)
     * @param  array<string, int|null>  $map  field → column
     * @return array<int, array{line:int, ok:bool, errors:string[], notes:string[], expense:?array, show:array}>
     */
    public static function check(Trip $trip, TripAccess $access, array $rows, array $map, int $firstLine = 2): array
    {
        $trip->loadMissing(['tripTravelers.traveler.guardians', 'families']);
        $self = $access->selfTravelerId();
        $adults = Expenses::adults($trip);
        $everyone = $trip->tripTravelers->pluck('traveler_id')->all();
        $people = self::names($trip);
        $cell = fn (array $r, string $f) => isset($map[$f]) && $map[$f] !== null ? trim((string) ($r[$map[$f]] ?? '')) : '';

        $out = [];
        foreach (array_values($rows) as $i => $r) {
            $errors = [];
            $notes = [];

            $item = mb_substr($cell($r, 'item'), 0, 160);
            if ($item === '') {
                $errors[] = 'No item: say what the expense was for.';
            }

            $cents = self::amount($cell($r, 'amount'));
            if ($cents === null) {
                $errors[] = $cell($r, 'amount') === '' ? 'No amount.' : 'The amount “'.$cell($r, 'amount').'” is not a number.';
            } elseif ($cents <= 0) {
                $errors[] = 'The amount must be more than zero.';
            }

            $date = self::date($cell($r, 'date'));
            if (! $date) {
                $errors[] = $cell($r, 'date') === '' ? 'No date.' : 'The date “'.$cell($r, 'date').'” could not be read. Try 2026-11-28.';
            }

            [$category, $catNote] = self::category($cell($r, 'category'));
            if ($catNote) {
                $notes[] = $catNote;
            }

            // Who paid: blank means you.
            $paidText = $cell($r, 'paid_by');
            $payer = $paidText === '' || in_array(mb_strtolower($paidText), ['me', 'i', 'myself', 'you'], true) ? $self : (self::find($people, $paidText)[0] ?? null);
            if (! $payer) {
                $errors[] = $paidText === '' ? 'Say who paid (you are not a traveler on this trip).' : 'Nobody on this trip is called “'.$paidText.'”.';
            } elseif (! in_array($payer, $adults, true)) {
                $errors[] = 'A child cannot be the person who paid.';
            } elseif ($payer !== $self && ! $access->canMoney()) {
                $errors[] = 'Only the Treasurer or a Trip Admin can import expenses someone else paid.';
            }

            // Who it covers: blank or "everyone" means the whole group; names and families otherwise.
            $splitText = $cell($r, 'split');
            $covers = [];
            if ($splitText === '' || in_array(mb_strtolower($splitText), ['everyone', 'all', 'everybody', 'group', 'all of us', 'the group'], true)) {
                $covers = $everyone;
            } else {
                foreach (preg_split('/\s*(?:,|;|\/|&|\+|\band\b)\s*/i', $splitText) as $token) {
                    if (trim($token) === '') {
                        continue;
                    }
                    $found = self::find($people, $token);
                    if (! $found) {
                        $errors[] = 'Nobody on this trip is called “'.trim($token).'”.';
                    }
                    $covers = array_merge($covers, $found);
                }
            }
            $covers = array_values(array_unique($covers));

            $note = mb_substr($cell($r, 'notes'), 0, 500);
            $ok = ! $errors && $covers;
            $out[] = [
                'line' => $firstLine + $i,
                'ok' => $ok,
                'errors' => $errors,
                'notes' => $notes,
                'expense' => $ok ? [
                    'title' => $item, 'category' => $category, 'cents' => $cents, 'spent_on' => $date, 'paid_by' => $payer,
                    'split_type' => 'equal', 'split' => Expenses::splitEqually($cents, $covers), 'note' => $note ?: null,
                ] : null,
                // What the preview shows for the row.
                'show' => [
                    'date' => $date, 'item' => $item, 'category' => Expense::CATEGORIES[$category], 'amount' => $cents,
                    'paidBy' => $payer ? ($people['id:'.$payer] ?? '') : $paidText,
                    'covers' => count($covers) === count($everyone) ? 'Everyone' : implode(', ', array_map(fn ($id) => $people['id:'.$id] ?? '', $covers)),
                    'notes' => $note,
                ],
            ];
        }

        return $out;
    }

    /** "$1,234.50", "1234,50 USD", "(20)" → cents; null when it is not a number. */
    public static function amount(string $v): ?int
    {
        $v = trim(str_ireplace(['usd', 'us$', '$', ' '], '', $v));
        if ($v === '') {
            return null;
        }
        if (preg_match('/^\((.*)\)$/', $v, $m)) {
            $v = '-'.$m[1];
        }
        // "1.234,50" (comma decimals) → "1234.50"; "1,234.50" → "1234.50"
        if (preg_match('/^-?\d{1,3}(\.\d{3})+,\d{1,2}$/', $v) || preg_match('/^-?\d+,\d{1,2}$/', $v)) {
            $v = str_replace(['.', ','], ['', '.'], $v);
        }
        $v = str_replace(',', '', $v);

        return is_numeric($v) ? (int) round(((float) $v) * 100) : null;
    }

    /** Excel day numbers (46353), "2026-11-28", "28 Nov 2026", "Nov 28" → "Y-m-d". */
    public static function date(string $v): ?string
    {
        if ($v === '') {
            return null;
        }
        if (is_numeric($v) && (float) $v > 20000 && (float) $v < 80000) {
            return Carbon::create(1899, 12, 30)->addDays((int) floor((float) $v))->toDateString();
        }
        try {
            return Carbon::parse($v)->toDateString();
        } catch (\Throwable) {
            return null;
        }
    }

    /** @return array{0:string, 1:?string} category key and a note when it was not recognised */
    public static function category(string $v): array
    {
        $w = trim(mb_strtolower($v));
        if ($w === '') {
            return ['other', 'No category, saved as Other.'];
        }
        foreach (Expense::CATEGORIES as $key => $label) {
            if ($w === $key || $w === mb_strtolower($label)) {
                return [$key, null];
            }
        }
        foreach (self::CATEGORY_WORDS as $key => $words) {
            foreach ($words as $word) {
                if ($w === $word || preg_match('/\b'.preg_quote($word, '/').'\b/', $w)) {
                    return [$key, null];
                }
            }
        }

        return ['other', '“'.$v.'” is not a category here, saved as Other.'];
    }

    /**
     * Names people can use: full names, first names (when only one person has it), and family
     * names ("The Morgans" or "Morgans" means the family's adults and children).
     *
     * @return array<string, int[]|string> "name:alex" → [ids], "id:12" → display name
     */
    private static function names(Trip $trip): array
    {
        $out = [];
        $firsts = [];
        foreach ($trip->tripTravelers as $tt) {
            $t = $tt->traveler;
            $out['name:'.mb_strtolower($t->full_name)] = [$t->id];
            $out['name:'.mb_strtolower(trim(preg_replace('/\s*\(.*?\)\s*/', ' ', $t->full_name)))] = [$t->id];
            $firsts[mb_strtolower($t->firstName())][] = $t->id;
            $out['id:'.$t->id] = $t->firstName();
        }
        foreach ($firsts as $first => $ids) {
            if (count($ids) === 1) {
                $out['name:'.$first] ??= $ids;
            }
        }
        foreach (Expenses::families($trip) as $f) {
            $members = array_merge($f['adults'], $f['kids']);
            $plain = mb_strtolower(trim(preg_replace('/^the\s+/i', '', $f['name'])));
            foreach ([mb_strtolower($f['name']), $plain, 'the '.$plain] as $n) {
                $out['name:'.$n] = $members;
            }
        }

        return $out;
    }

    /** @return int[] */
    private static function find(array $people, string $name): array
    {
        return $people['name:'.trim(mb_strtolower($name))] ?? [];
    }
}
