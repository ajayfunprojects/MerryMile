<?php

use App\Models\Expense;
use App\Support\ExpenseImport;
use App\Support\Expenses;
use Illuminate\Http\UploadedFile;

// Importing expenses from someone's own spreadsheet (Excel or CSV), and expense categories.

/** A minimal but real .xlsx file: shared strings, an inline string, a number and an Excel date. */
function xlsxFile(array $rows): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'xlsx');
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::OVERWRITE);
    $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Trip costs" sheetId="1" r:id="rId1"/></sheets></workbook>');
    $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>');
    $strings = [];
    $sheet = '';
    foreach ($rows as $r => $cells) {
        $sheet .= '<row r="'.($r + 1).'">';
        foreach ($cells as $c => $v) {
            $ref = chr(65 + $c).($r + 1);
            if (is_int($v) || is_float($v)) {
                $sheet .= "<c r=\"$ref\"><v>$v</v></c>";
            } elseif (str_starts_with($v, 'inline:')) {
                $sheet .= "<c r=\"$ref\" t=\"inlineStr\"><is><t>".htmlspecialchars(substr($v, 7)).'</t></is></c>';
            } else {
                $strings[] = $v;
                $sheet .= "<c r=\"$ref\" t=\"s\"><v>".(count($strings) - 1).'</v></c>';
            }
        }
        $sheet .= '</row>';
    }
    $zip->addFromString('xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'.implode('', array_map(fn ($s) => '<si><t>'.htmlspecialchars($s).'</t></si>', $strings)).'</sst>');
    $zip->addFromString('xl/worksheets/sheet1.xml', '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'.$sheet.'</sheetData></worksheet>');
    $zip->close();

    return new UploadedFile($path, 'trip-costs.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
}

it('reads an Excel file, including Excel dates, and guesses the columns from the headings', function () {
    $r = tripWithRoles();
    $file = xlsxFile([
        ['When', 'Description', 'Type', 'Cost', 'Who paid', 'Split between', 'Comments'],
        [46353, 'Dinner at the river cafe', 'Dinner', 120.5, 'Alex', 'Everyone', 'inline:Great fish'],
    ]);

    $res = $this->actingAs($r['admin'])->post("/trips/{$r['trip']->id}/expenses/read-file", ['file' => $file], ['Accept' => 'application/json'])->assertOk();
    expect($res->json('rows.1'))->toBe(['46353', 'Dinner at the river cafe', 'Dinner', '120.5', 'Alex', 'Everyone', 'Great fish'])
        ->and($res->json('guess'))->toBe(['date' => 0, 'item' => 1, 'category' => 2, 'amount' => 3, 'paid_by' => 4, 'split' => 5, 'notes' => 6])
        ->and(ExpenseImport::date('46353'))->toBe('2026-11-27');
});

it('reads a CSV file with semicolons and rejects other file types', function () {
    $r = tripWithRoles();
    $csv = UploadedFile::fake()->createWithContent('costs.csv', "\xEF\xBB\xBFDate;Item;Amount\n2026-11-28;Taxi;\"1.234,50\"\n");
    $res = $this->actingAs($r['adult'])->post("/trips/{$r['trip']->id}/expenses/read-file", ['file' => $csv], ['Accept' => 'application/json'])->assertOk();
    expect($res->json('rows'))->toBe([['Date', 'Item', 'Amount'], ['2026-11-28', 'Taxi', '1.234,50']])
        ->and(ExpenseImport::amount('1.234,50'))->toBe(123450)
        ->and(ExpenseImport::amount('$1,234.50'))->toBe(123450)
        ->and(ExpenseImport::amount('abc'))->toBeNull();

    $this->actingAs($r['adult'])->post("/trips/{$r['trip']->id}/expenses/read-file", ['file' => UploadedFile::fake()->create('photo.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])
        ->assertStatus(422)->assertJsonPath('errors.file.0', fn ($m) => str_contains($m, 'Excel (.xlsx) or CSV'));
    $this->actingAs($r['viewer'])->post("/trips/{$r['trip']->id}/expenses/read-file", ['file' => $csv], ['Accept' => 'application/json'])->assertForbidden();
});

it('checks every row, explains problems, and saves only the good rows', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $this->actingAs($r['admin'])->post("/trips/{$trip->id}/families", ['name' => 'The Morgans', 'members' => [$r['admin']->selfTraveler->id]]);
    $rows = [
        ['Date', 'Item', 'Category', 'Amount', 'Paid by', 'For', 'Notes'],
        ['2026-11-28', 'Hotel deposit', 'Hotel', '$300', 'Alex', 'everyone', 'Paid at check-in'],
        ['2026-11-29', 'Taxi to airport', 'cab', '40', 'Sam Adult', 'Sam Adult, Morgans', ''],
        ['2026-11-29', 'Mystery', 'Spa', '20', 'Alex', 'Jordan Planner', ''],
        ['nope', '', 'Food', 'ten', 'Zed', 'Nobody', ''],
    ];
    $map = ['date' => 0, 'item' => 1, 'category' => 2, 'amount' => 3, 'paid_by' => 4, 'split' => 5, 'notes' => 6];

    $check = $this->actingAs($r['admin'])->postJson("/trips/{$trip->id}/expenses/import", ['rows' => $rows, 'map' => $map, 'header' => true])->assertOk();
    expect($check->json('ok'))->toBe(3)->and($check->json('saved'))->toBe(0)->and(Expense::count())->toBe(0)
        ->and($check->json('rows.0.show'))->category->toBe('Stay')->covers->toBe('Everyone')->amount->toBe(30000)
        ->and($check->json('rows.1.show.category'))->toBe('Local transport')
        ->and($check->json('rows.2.notes.0'))->toContain('“Spa” is not a category here, saved as Other')
        ->and($check->json('rows.3'))->ok->toBeFalse()->line->toBe(5)
        ->and(implode(' ', $check->json('rows.3.errors')))->toContain('No item')->toContain('“ten” is not a number')->toContain('“nope” could not be read')->toContain('Nobody on this trip is called “Zed”');

    $this->actingAs($r['admin'])->postJson("/trips/{$trip->id}/expenses/import", ['rows' => $rows, 'map' => $map, 'header' => true, 'save' => true])->assertJsonPath('saved', 3);
    $hotel = Expense::where('title', 'Hotel deposit')->first();
    expect($hotel)->category->toBe('stay')->note->toBe('Paid at check-in')->amount->toBe('300.00')
        ->and(Expenses::cents($hotel->shares()->sum('amount')))->toBe(30000)
        ->and(Expense::where('title', 'Taxi to airport')->first()->shares()->count())->toBe(2) // Sam + the Morgans (Alex)
        ->and(Expense::where('title', 'Mystery')->first()->category)->toBe('other');
});

it('lets travelers import only expenses they paid; the Treasurer and Admin import anyone’s', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $rows = [['Item', 'Amount', 'Paid by'], ['Snacks', '12', ''], ['Boat', '50', 'Alex']];
    $map = ['item' => 0, 'amount' => 1, 'paid_by' => 2, 'date' => null];

    $res = $this->actingAs($r['adult'])->postJson("/trips/{$trip->id}/expenses/import", ['rows' => [['Date', 'Item', 'Amount', 'Paid by'], ['2026-11-28', 'Snacks', '12', ''], ['2026-11-28', 'Boat', '50', 'Alex']], 'map' => ['date' => 0, 'item' => 1, 'amount' => 2, 'paid_by' => 3], 'header' => true, 'save' => true]);
    expect($res->json('saved'))->toBe(1)
        ->and($res->json('rows.1.errors.0'))->toContain('Only the Treasurer or a Trip Admin')
        ->and(Expense::first()->paid_by_traveler_id)->toBe($r['adult']->selfTraveler->id);

    $this->actingAs($r['viewer'])->postJson("/trips/{$trip->id}/expenses/import", ['rows' => $rows, 'map' => $map])->assertForbidden();
    $this->actingAs($r['adult'])->postJson("/trips/{$trip->id}/expenses/import", ['rows' => $rows, 'map' => ['date' => 0]])->assertStatus(422);
});

it('requires an item and a category on every expense, with optional notes', function () {
    $r = tripWithRoles();
    $trip = $r['trip'];
    $base = ['amount' => 30, 'spent_on' => '2026-11-28', 'split_type' => 'equal', 'travelers' => $trip->tripTravelers()->pluck('traveler_id')->all()];

    $this->actingAs($r['adult'])->post("/trips/{$trip->id}/expenses", $base + ['title' => '', 'category' => ''])->assertSessionHasErrors(['title', 'category']);
    $this->actingAs($r['adult'])->post("/trips/{$trip->id}/expenses", $base + ['title' => 'Visa fee', 'category' => 'activity'])->assertSessionHasErrors('category'); // old key is gone
    $this->actingAs($r['adult'])->post("/trips/{$trip->id}/expenses", $base + ['title' => 'Visa fee', 'category' => 'fees', 'note' => 'e-Visa for Sam'])->assertSessionHasNoErrors();
    expect(Expense::first())->category->toBe('fees')->note->toBe('e-Visa for Sam');
});
