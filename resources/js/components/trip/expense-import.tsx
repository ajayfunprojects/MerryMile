import { router } from '@inertiajs/react';
import { useState } from 'react';
import { fd, xsrf } from '../../lib/util';
import type { Trip } from '../../types';
import { Modal, useToast } from '../ui';
import { usd } from './expenses';

type Field = 'date' | 'item' | 'category' | 'amount' | 'paid_by' | 'split' | 'notes';
const FIELDS: [Field, string, string][] = [
    ['date', 'Date', 'Excel dates, 2026-11-28 or 28 Nov 2026'],
    ['item', 'Item (required)', 'What the expense was for'],
    ['category', 'Category', 'e.g. Hotel, Taxi, Dinner; anything else becomes Other'],
    ['amount', 'Amount (required)', 'In USD, e.g. 120.50'],
    ['paid_by', 'Paid by', 'A name on the trip; blank means you'],
    ['split', 'Split between', 'Names or families, comma separated; blank or “Everyone” means the whole group'],
    ['notes', 'Notes', 'Anything extra'],
];
type Map = Record<Field, number | null>;
type Checked = { line: number; ok: boolean; errors: string[]; notes: string[]; show: { date: string | null; item: string; category: string; amount: number | null; paidBy: string; covers: string; notes: string } };

async function send(url: string, body: FormData | object) {
    const isForm = body instanceof FormData;
    const r = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf(), ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
        body: isForm ? body : JSON.stringify(body),
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(json.message && !json.errors ? json.message : (Object.values(json.errors || {}).flat()[0] as string) || 'Something went wrong. Please try again.');
    return json;
}

const colName = (i: number) => String.fromCharCode(65 + i);

/** Import expenses from the group's own spreadsheet: pick a file, match the columns, check, import. */
export function ExpenseImport({ t, onClose }: { t: Trip; onClose: () => void }) {
    const toast = useToast();
    const [rows, setRows] = useState<string[][] | null>(null);
    const [width, setWidth] = useState(0);
    const [map, setMap] = useState<Map>({ date: null, item: null, category: null, amount: null, paid_by: null, split: null, notes: null });
    const [header, setHeader] = useState(true);
    const [checked, setChecked] = useState<Checked[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [fileName, setFileName] = useState('');

    const read = async (file: File) => {
        setErr('');
        setChecked(null);
        setFileName(file.name);
        setBusy(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const r = await send(`/trips/${t.id}/expenses/read-file`, fd);
            setRows(r.rows);
            setWidth(r.width);
            setMap(r.guess);
            if (r.tooMany) setErr('Only the first 500 rows were read. Split bigger files.');
        } catch (e) {
            setErr((e as Error).message);
        } finally {
            setBusy(false);
        }
    };
    const run = async (save: boolean) => {
        setErr('');
        setBusy(true);
        try {
            const r = await send(`/trips/${t.id}/expenses/import`, { rows, map, header, save });
            if (save) {
                toast(`${r.saved} ${r.saved === 1 ? 'expense' : 'expenses'} imported.`);
                router.reload({ only: ['trip'] });
                onClose();
            } else setChecked(r.rows);
        } catch (e) {
            setErr((e as Error).message);
        } finally {
            setBusy(false);
        }
    };
    // A small example file, with this trip's own names, showing a layout that works.
    const sample = () => {
        const names = t.travelers.filter((p) => !p.isMinor).map((p) => p.first);
        const lines = [
            ['Date', 'Item', 'Category', 'Amount', 'Paid by', 'Split between', 'Notes'],
            [t.start, 'Hotel deposit', 'Stay', '300', names[0] ?? '', 'Everyone', 'Paid at check-in'],
            [t.start, 'Airport taxi', 'Taxi', '40', names[1] ?? names[0] ?? '', names.slice(0, 2).join(', '), ''],
        ];
        const csv = lines.map((l) => l.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = 'merrymile-expenses-sample.csv';
        a.click();
    };

    const heads = rows ? (header ? rows[0] : []) : [];
    const options = Array.from({ length: width }, (_, i) => ({ i, label: `Column ${colName(i)}${heads[i] ? ': ' + heads[i] : ''}` }));
    const dataRows = rows ? (header ? rows.slice(1) : rows) : [];
    const good = checked?.filter((r) => r.ok).length ?? 0;

    return (
        <Modal label="Import expenses" onClose={onClose} wide>
            <div className="row between">
                <div>
                    <h2>Import expenses from a spreadsheet</h2>
                    <p className="muted sm">Excel (.xlsx) or CSV, in your own layout. Nothing is saved until you check the rows and press Import.</p>
                </div>
                <button className="btn ghost sm" onClick={onClose}>
                    Close
                </button>
            </div>

            <div className="row">
                <label className="btn sm" style={{ cursor: busy ? 'default' : 'pointer' }}>
                    {rows ? 'Choose another file' : 'Choose a file'}
                    <input
                        type="file"
                        accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        className="sr"
                        disabled={busy}
                        onChange={(e) => e.target.files?.[0] && read(e.target.files[0])}
                    />
                </label>
                <button type="button" className="linkish xs" onClick={sample}>
                    Download a sample file
                </button>
                {fileName && <span className="xs muted">{fileName}</span>}
            </div>
            {err && (
                <div className="err" role="alert">
                    {err}
                </div>
            )}

            {rows && (
                <>
                    <div className="stack" style={{ gap: 10 }}>
                        <div className="row between">
                            <h3 className="sm">Which column has what?</h3>
                            <label className="row xs" style={{ gap: 6 }}>
                                <input
                                    type="checkbox"
                                    checked={header}
                                    onChange={(e) => {
                                        setHeader(e.target.checked);
                                        setChecked(null);
                                    }}
                                />
                                The first row is headings
                            </label>
                        </div>
                        <div className="mapgrid">
                            {FIELDS.map(([k, label, help]) => (
                                <div key={k} className="fld">
                                    <label htmlFor={'map-' + k}>{label}</label>
                                    <select
                                        id={'map-' + k}
                                        value={map[k] ?? ''}
                                        onChange={(e) => {
                                            setMap({ ...map, [k]: e.target.value === '' ? null : Number(e.target.value) });
                                            setChecked(null);
                                        }}
                                    >
                                        <option value="">Not in this file</option>
                                        {options.map((o) => (
                                            <option key={o.i} value={o.i}>
                                                {o.label}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="xs muted">{help}</span>
                                </div>
                            ))}
                        </div>
                        <p className="xs muted">
                            {dataRows.length} {dataRows.length === 1 ? 'row' : 'rows'} to import.
                        </p>
                    </div>
                    <div className="row">
                        <button className="btn" disabled={busy || map.item === null || map.amount === null} onClick={() => run(false)}>
                            {busy && !checked ? 'Checking…' : 'Check rows'}
                        </button>
                        {(map.item === null || map.amount === null) && <span className="xs muted">Choose the item and amount columns first.</span>}
                    </div>
                </>
            )}

            {checked && (
                <div className="stack" style={{ gap: 10 }}>
                    <h3 className="sm">
                        {good} ready to import{checked.length - good ? ` · ${checked.length - good} with problems (they will be skipped)` : ''}
                    </h3>
                    <div className="tablewrap">
                        <table className="imptable">
                            <thead>
                                <tr>
                                    <th>Row</th>
                                    <th>Date</th>
                                    <th>Item</th>
                                    <th>Category</th>
                                    <th className="n">Amount</th>
                                    <th>Paid by</th>
                                    <th>Split between</th>
                                </tr>
                            </thead>
                            <tbody>
                                {checked.map((r) => (
                                    <tr key={r.line} className={r.ok ? '' : 'bad'}>
                                        <td>{r.line}</td>
                                        <td>{r.show.date ? fd(r.show.date, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td>
                                        <td>
                                            {r.show.item || '—'}
                                            {r.show.notes && <div className="xs muted">{r.show.notes}</div>}
                                            {r.errors.map((e) => (
                                                <div key={e} className="xs err">
                                                    {e}
                                                </div>
                                            ))}
                                            {r.notes.map((n) => (
                                                <div key={n} className="xs muted">
                                                    {n}
                                                </div>
                                            ))}
                                        </td>
                                        <td>{r.show.category}</td>
                                        <td className="n">{r.show.amount !== null ? usd(r.show.amount) : '—'}</td>
                                        <td>{r.show.paidBy || '—'}</td>
                                        <td>{r.show.covers || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="row">
                        <button className="btn coral" disabled={busy || !good} onClick={() => run(true)}>
                            {busy ? 'Importing…' : `Import ${good} ${good === 1 ? 'expense' : 'expenses'}`}
                        </button>
                        <span className="xs muted">Fix problem rows in your file and choose it again to include them.</span>
                    </div>
                </div>
            )}
        </Modal>
    );
}
