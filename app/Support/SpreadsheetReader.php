<?php

namespace App\Support;

use RuntimeException;
use ZipArchive;

/**
 * Reads the first sheet of an Excel (.xlsx) file, or a CSV file, into rows of text, without any
 * extra packages: an .xlsx file is a zip of XML parts. Limits keep a hostile file from using up
 * memory: 2 MB upload (checked by the controller), 20 MB per unzipped part, 500 rows, 30 columns.
 */
class SpreadsheetReader
{
    public const MAX_ROWS = 500;

    public const MAX_COLS = 30;

    private const MAX_PART_BYTES = 20 * 1024 * 1024;

    /** @return array<int, array<int, string>> rows of cell text (empty rows dropped) */
    public static function read(string $path, string $extension): array
    {
        $rows = strtolower($extension) === 'xlsx' ? self::xlsx($path) : self::csv($path);

        return array_values(array_filter($rows, fn ($r) => implode('', $r) !== ''));
    }

    /** @return array<int, array<int, string>> */
    private static function csv(string $path): array
    {
        $text = (string) file_get_contents($path);
        $text = preg_replace('/^\xEF\xBB\xBF/', '', $text); // byte-order mark
        if (! mb_check_encoding($text, 'UTF-8')) {
            $text = mb_convert_encoding($text, 'UTF-8', 'Windows-1252');
        }
        $first = strtok($text, "\n") ?: '';
        $delimiter = collect([',', ';', "\t"])->sortByDesc(fn ($d) => substr_count($first, $d))->first();
        $h = fopen('php://memory', 'r+');
        fwrite($h, $text);
        rewind($h);
        $rows = [];
        while (($r = fgetcsv($h, 0, $delimiter, '"', '')) !== false && count($rows) < self::MAX_ROWS + 1) {
            $rows[] = array_map(fn ($v) => trim((string) $v), array_slice($r, 0, self::MAX_COLS));
        }
        fclose($h);

        return $rows;
    }

    /** @return array<int, array<int, string>> */
    private static function xlsx(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new RuntimeException('That file could not be opened as an Excel workbook.');
        }
        try {
            $part = function (string $name) use ($zip): ?\SimpleXMLElement {
                $stat = $zip->statName($name);
                if ($stat === false) {
                    return null;
                }
                if ($stat['size'] > self::MAX_PART_BYTES) {
                    throw new RuntimeException('That workbook is too large to read.');
                }
                $xml = simplexml_load_string((string) $zip->getFromName($name), 'SimpleXMLElement', LIBXML_NONET);

                return $xml ?: null;
            };

            // The first sheet in the workbook, wherever its file is.
            $book = $part('xl/workbook.xml');
            $rels = $part('xl/_rels/workbook.xml.rels');
            $sheetFile = 'xl/worksheets/sheet1.xml';
            if ($book && $rels && isset($book->sheets->sheet[0])) {
                $rid = (string) $book->sheets->sheet[0]->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'];
                foreach ($rels->Relationship as $rel) {
                    if ((string) $rel['Id'] === $rid) {
                        $target = ltrim((string) $rel['Target'], '/');
                        $sheetFile = str_starts_with($target, 'xl/') ? $target : 'xl/'.$target;
                    }
                }
            }

            $strings = [];
            if ($ss = $part('xl/sharedStrings.xml')) {
                foreach ($ss->si as $si) {
                    $strings[] = self::text($si);
                }
            }

            $sheet = $part($sheetFile);
            if (! $sheet) {
                throw new RuntimeException('That workbook has no sheet to read.');
            }
            $rows = [];
            foreach ($sheet->sheetData->row as $row) {
                if (count($rows) > self::MAX_ROWS) {
                    break;
                }
                $cells = [];
                $next = 0;
                foreach ($row->c as $c) {
                    // Cell positions ("C12") are optional in the format; without one, cells are in order.
                    $col = isset($c['r']) ? self::column((string) $c['r']) : $next;
                    $next = ($col ?? $next) + 1;
                    if ($col === null || $col >= self::MAX_COLS) {
                        continue;
                    }
                    $v = (string) $c->v;
                    $cells[$col] = trim(match ((string) $c['t']) {
                        's' => $strings[(int) $v] ?? '',
                        'inlineStr' => self::text($c->is),
                        'b' => $v === '1' ? 'TRUE' : 'FALSE',
                        default => $v,
                    });
                }
                $width = $cells ? max(array_keys($cells)) + 1 : 0;
                $rows[] = array_map(fn ($i) => $cells[$i] ?? '', range(0, max(0, $width - 1)));
            }

            return $rows;
        } finally {
            $zip->close();
        }
    }

    /** All text inside a shared-string or inline-string item (rich text has several runs). */
    private static function text(?\SimpleXMLElement $el): string
    {
        if (! $el) {
            return '';
        }
        if (isset($el->t)) {
            return (string) $el->t;
        }
        $out = '';
        foreach ($el->r as $run) {
            $out .= (string) $run->t;
        }

        return $out;
    }

    /** "C12" → 2 (zero-based column). */
    private static function column(string $ref): ?int
    {
        if (! preg_match('/^([A-Z]+)\d*$/', $ref, $m)) {
            return null;
        }
        $n = 0;
        foreach (str_split($m[1]) as $ch) {
            $n = $n * 26 + (ord($ch) - 64);
        }

        return $n - 1;
    }
}
