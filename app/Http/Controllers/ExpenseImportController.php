<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Trip;
use App\Support\ExpenseImport;
use App\Support\Expenses;
use App\Support\SpreadsheetReader;
use App\Support\TripAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Import expenses from someone's own spreadsheet (Excel or CSV): read it, let them say which
 * column is which, check every row, then save the good ones. Anyone who can add expenses may
 * import; only the Treasurer or an Admin may import expenses other people paid.
 */
class ExpenseImportController extends Controller
{
    /** Step 1: read the file and guess the columns. Nothing is saved; the rows go back to the page. */
    public function read(Request $request, Trip $trip): JsonResponse
    {
        TripAccess::for($trip, $request->user())->abortUnless('add-expense');
        $request->validate(['file' => 'required|file|max:2048|mimes:xlsx,csv,txt'], [
            'file.mimes' => 'Upload an Excel (.xlsx) or CSV file. Older .xls files: save as .xlsx first.',
            'file.max' => 'That file is over 2 MB.',
        ]);
        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension()) === 'xlsx' ? 'xlsx' : 'csv';
        try {
            $rows = SpreadsheetReader::read($file->getRealPath(), $ext);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }
        if (count($rows) < 1) {
            throw ValidationException::withMessages(['file' => 'That file has no rows to import.']);
        }
        $width = max(array_map('count', $rows));

        return response()->json([
            'rows' => array_slice($rows, 0, SpreadsheetReader::MAX_ROWS + 1),
            'width' => $width,
            'guess' => ExpenseImport::guess($rows[0]),
            'tooMany' => count($rows) > SpreadsheetReader::MAX_ROWS + 1,
        ]);
    }

    /** Step 2: check the rows with the chosen columns; with save=true, save every row that passed. */
    public function import(Request $request, Trip $trip): JsonResponse
    {
        $access = TripAccess::for($trip, $request->user())->abortUnless('add-expense');
        $data = $request->validate([
            'rows' => 'required|array|max:'.(SpreadsheetReader::MAX_ROWS + 1),
            'rows.*' => 'array|max:'.SpreadsheetReader::MAX_COLS,
            'rows.*.*' => 'nullable|string|max:500',
            'map' => 'required|array',
            'map.*' => 'nullable|integer|min:0|max:'.(SpreadsheetReader::MAX_COLS - 1),
            'header' => 'boolean',
            'save' => 'boolean',
        ]);
        $map = array_intersect_key($data['map'], array_flip(ExpenseImport::FIELDS));
        foreach (['item', 'amount'] as $needed) {
            if (! isset($map[$needed])) {
                throw ValidationException::withMessages(['map' => 'Choose which column has the '.($needed === 'item' ? 'item (what it was for)' : 'amount').'.']);
            }
        }
        $header = $request->boolean('header', true);
        $rows = $header ? array_slice($data['rows'], 1) : $data['rows'];
        $checked = ExpenseImport::check($trip, $access, $rows, $map, $header ? 2 : 1);

        $saved = 0;
        if ($request->boolean('save')) {
            DB::transaction(function () use ($checked, $trip, $request, &$saved) {
                foreach ($checked as $row) {
                    if ($row['ok']) {
                        Expenses::record($trip, $row['expense'], $request->user());
                        $saved++;
                    }
                }
            });
            AuditLog::record('expense.imported', $request->user(), $trip, $trip->id, ['rows' => $saved]);
        }

        return response()->json([
            'rows' => array_map(fn ($r) => array_diff_key($r, ['expense' => 1]), $checked),
            'ok' => count(array_filter($checked, fn ($r) => $r['ok'])),
            'saved' => $saved,
        ]);
    }
}
