import { useState } from 'react';
import { fd, money, todayIso } from '../../lib/util';
import type { Day, Item, Trip } from '../../types';
import { act, Chip, Field, MoreMenu } from '../ui';
import { Go, scrollToDay } from './shared';
import { OnSubBar } from './subbar';

type Filter = 'all' | 'tobook' | 'booked' | 'ideas';
type Row = { x: Item; d: Day };

const dayLabel = (d: Day) => `Day ${d.n} · ${fd(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}`;

/**
 * Plan > Activities: every activity of the trip in one list, grouped by what still needs doing.
 * Days stays the day-by-day timeline; this is the booking checklist, like Stays and Flights.
 */
export function ActivitiesTab({ trip: t, go }: { trip: Trip; go: Go }) {
    const rows: Row[] = t.days.flatMap((d) => d.items.filter((x) => x.status !== 'dismissed').map((x) => ({ x, d })));
    const toBook = rows.filter((r) => r.x.status === 'planned');
    const booked = rows.filter((r) => r.x.status === 'booked');
    const ideas = rows.filter((r) => r.x.status === 'suggested');
    const spent = rows.reduce((n, r) => n + (r.x.actual ?? 0), 0);
    const [flt, setFlt] = useState<Filter>(() => {
        const q = new URLSearchParams(window.location.search).get('filter');
        return q === 'tobook' || q === 'booked' || q === 'ideas' ? q : 'all';
    });
    const [adding, setAdding] = useState(false);
    const pick = (k: Filter) => setFlt(flt === k && k !== 'all' ? 'all' : k);
    const groups: [Filter, string, Row[], string][] = [
        ['tobook', 'To book', toBook, 'Nothing left to book.'],
        ['ideas', 'Ideas to review', ideas, ''],
        ['booked', 'Booked', booked, 'Nothing booked yet.'],
    ];

    return (
        <div className="stack">
            <OnSubBar>
                <div className="stats" role="group" aria-label="Show activities">
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'all'} onClick={() => pick('all')}>
                        <b>{rows.length}</b>
                        <span>activities</span>
                    </button>
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'tobook'} disabled={!toBook.length} onClick={() => pick('tobook')}>
                        <b>{toBook.length}</b>
                        <span>to book</span>
                    </button>
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'booked'} disabled={!booked.length} onClick={() => pick('booked')}>
                        <b>
                            {booked.length}/{rows.length - ideas.length}
                        </b>
                        <span>booked</span>
                    </button>
                    {ideas.length > 0 && (
                        <button type="button" className="stat statbtn" aria-pressed={flt === 'ideas'} onClick={() => pick('ideas')}>
                            <b>{ideas.length}</b>
                            <span>ideas to review</span>
                        </button>
                    )}
                    {t.can.money && (
                        <div className="stat">
                            <b>{money(spent) || '$0'}</b>
                            <span>actual cost entered</span>
                        </div>
                    )}
                </div>
            </OnSubBar>

            {t.can.edit && t.days.length > 0 && (adding ? <AddForm t={t} onClose={() => setAdding(false)} /> : (
                <div className="row">
                    <button type="button" className="btn coral" onClick={() => setAdding(true)}>
                        + Add an activity
                    </button>
                    <button type="button" className="btn ghost" onClick={() => go('plan', 'days')}>
                        See them day by day
                    </button>
                </div>
            ))}

            {!rows.length && <div className="card muted sm">No activities yet. Add one, or open Days to get suggestions that match the group’s interests.</div>}

            {groups
                .filter(([k, , list]) => (flt === 'all' ? list.length > 0 : flt === k))
                .map(([k, title, list, empty]) => (
                    <section key={k} className="card stack" aria-labelledby={'ag-' + k} style={{ gap: 0 }}>
                        <div className="row between" style={{ marginBottom: 6 }}>
                            <h2 id={'ag-' + k}>{title}</h2>
                            <span className="muted sm">{list.length}</span>
                        </div>
                        {list.length ? list.map((r) => <ActivityRow key={r.x.id} t={t} r={r} go={go} />) : <p className="sm muted">{empty}</p>}
                    </section>
                ))}
        </div>
    );
}

function AddForm({ t, onClose }: { t: Trip; onClose: () => void }) {
    const today = t.days.find((d) => d.date === todayIso());
    const [f, setF] = useState({ text: '', day: String((today ?? t.days[0]).id), fixed: '' });
    const [busy, setBusy] = useState(false);
    return (
        <form
            className="card stack"
            onSubmit={(e) => {
                e.preventDefault();
                if (!f.text.trim()) return;
                setBusy(true);
                act('post', `/days/${f.day}/activities`, { text: f.text.trim(), fixed: f.fixed.trim() || null }, { onSuccess: onClose, onFinish: () => setBusy(false) });
            }}
        >
            <h2>Add an activity</h2>
            <Field id="na-text" label="Activity">
                <input id="na-text" value={f.text} placeholder="e.g. Jeep safari, Kaziranga central range" onChange={(e) => setF({ ...f, text: e.target.value })} autoFocus />
            </Field>
            <div className="g2">
                <Field id="na-day" label="Day">
                    <select id="na-day" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>
                        {t.days.map((d) => (
                            <option key={d.id} value={d.id}>
                                {dayLabel(d)}
                                {d.title ? ' · ' + d.title : ''}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field id="na-time" label="Time (optional)">
                    <input id="na-time" value={f.fixed} placeholder="e.g. 6:00 AM, or Evening" maxLength={20} onChange={(e) => setF({ ...f, fixed: e.target.value })} />
                </Field>
            </div>
            <div className="row">
                <button className="btn" disabled={busy || !f.text.trim()}>
                    Add
                </button>
                <button type="button" className="btn ghost" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

function ActivityRow({ t, r, go }: { t: Trip; r: Row; go: Go }) {
    const { x, d } = r;
    const [open, setOpen] = useState<null | 'book' | 'edit'>(null);
    const openDay = () => {
        go('plan', 'days');
        scrollToDay(d.n);
    };
    const edit = t.can.edit;
    return (
        <div className="actrow">
            <div className="actmain">
                <span className={'dot ' + x.status} aria-hidden="true"></span>
                <div className="grow" style={{ minWidth: 0 }}>
                    <b>{x.text}</b>
                    <div className="xs muted">
                        <button type="button" className="linkish xs" onClick={openDay}>
                            {dayLabel(d)}
                        </button>
                        {d.title ? ' · ' + d.title : ''}
                        {x.fixed ? ' · ' + x.fixed : ''}
                        {x.interest ? ' · ' + x.interest : ''}
                    </div>
                    {x.status === 'booked' && (x.conf || x.actual != null) && (
                        <div className="xs muted">
                            {x.conf ? 'Ref ' + x.conf : ''}
                            {x.conf && x.actual != null ? ' · ' : ''}
                            {x.actual != null ? money(x.actual) : ''}
                        </div>
                    )}
                    {x.warn && (
                        <div className="warnbox" style={{ marginTop: 6 }}>
                            {x.warn}
                        </div>
                    )}
                </div>
                <div className="row" style={{ flex: 'none', gap: 6 }}>
                    {x.status === 'booked' && <Chip cls="ok">Booked</Chip>}
                    {edit && x.status === 'planned' && !open && (
                        <button type="button" className="btn sm" onClick={() => setOpen('book')}>
                            Mark booked
                        </button>
                    )}
                    {edit && x.status === 'suggested' && (
                        <>
                            <button type="button" className="btn sm" onClick={() => act('patch', `/activities/${x.id}`, { status: 'planned' })}>
                                Add to plan
                            </button>
                            <button type="button" className="btn ghost sm" onClick={() => act('patch', `/activities/${x.id}`, { status: 'dismissed' })}>
                                Dismiss
                            </button>
                        </>
                    )}
                    {edit && x.status !== 'suggested' && (
                        <MoreMenu
                            label={'More for ' + x.text}
                            items={[
                                { label: 'Edit or move', onSelect: () => setOpen('edit') },
                                x.status === 'booked' ? { label: 'Booking details', onSelect: () => setOpen('book') } : { label: 'Mark booked', onSelect: () => setOpen('book') },
                                ...(x.status === 'booked' ? [{ label: 'Mark not booked', onSelect: () => act('patch', `/activities/${x.id}`, { status: 'planned' }) }] : []),
                                { label: 'Remove', danger: true, onSelect: () => confirm(`Remove “${x.text}”?`) && act('delete', `/activities/${x.id}`) },
                            ]}
                        />
                    )}
                </div>
            </div>
            {open === 'book' && <BookForm t={t} x={x} onClose={() => setOpen(null)} />}
            {open === 'edit' && <EditForm t={t} x={x} d={d} onClose={() => setOpen(null)} />}
        </div>
    );
}

/** Booked: a booking reference (everyone on the trip but Viewers sees it) and, for money people, what it cost. */
function BookForm({ t, x, onClose }: { t: Trip; x: Item; onClose: () => void }) {
    const [f, setF] = useState({ conf: x.conf ?? '', cost: x.actual != null ? String(x.actual) : '' });
    const [busy, setBusy] = useState(false);
    const save = () => {
        setBusy(true);
        const costChanged = t.can.money && f.cost !== (x.actual != null ? String(x.actual) : '');
        act('patch', `/activities/${x.id}`, { status: 'booked', conf: f.conf.trim() || null }, {
            onSuccess: () => {
                if (costChanged) act('patch', `/activities/${x.id}/cost`, { actual: f.cost === '' ? null : Number(f.cost) }, { onSuccess: onClose, onFinish: () => setBusy(false) });
                else onClose();
            },
            onFinish: () => !costChanged && setBusy(false),
        });
    };
    return (
        <div className="actform">
            <div className="g2">
                <Field id={'ac-' + x.id} label="Booking reference (optional)">
                    <input id={'ac-' + x.id} value={f.conf} maxLength={300} placeholder="e.g. SAFARI-4471" onChange={(e) => setF({ ...f, conf: e.target.value })} autoFocus />
                </Field>
                {t.can.money && (
                    <Field id={'acc-' + x.id} label="Actual cost, USD (optional)">
                        <input id={'acc-' + x.id} type="number" inputMode="decimal" min="0" step="0.01" value={f.cost} placeholder="0.00" onChange={(e) => setF({ ...f, cost: e.target.value })} />
                    </Field>
                )}
            </div>
            <div className="row">
                <button type="button" className="btn sm" disabled={busy} onClick={save}>
                    {x.status === 'booked' ? 'Save' : 'Mark booked'}
                </button>
                <button type="button" className="btn ghost sm" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </div>
    );
}

/** Rename, set a time, or move to another day. */
function EditForm({ t, x, d, onClose }: { t: Trip; x: Item; d: Day; onClose: () => void }) {
    const [f, setF] = useState({ text: x.text, fixed: x.fixed ?? '', day: String(d.id) });
    const [busy, setBusy] = useState(false);
    return (
        <div className="actform">
            <Field id={'ae-' + x.id} label="Activity">
                <input id={'ae-' + x.id} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} autoFocus />
            </Field>
            <div className="g2">
                <Field id={'aed-' + x.id} label="Day">
                    <select id={'aed-' + x.id} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })}>
                        {t.days.map((dd) => (
                            <option key={dd.id} value={dd.id}>
                                {dayLabel(dd)}
                                {dd.title ? ' · ' + dd.title : ''}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field id={'aet-' + x.id} label="Time (optional)">
                    <input id={'aet-' + x.id} value={f.fixed} maxLength={20} placeholder="e.g. 6:00 AM" onChange={(e) => setF({ ...f, fixed: e.target.value })} />
                </Field>
            </div>
            <div className="row">
                <button
                    type="button"
                    className="btn sm"
                    disabled={busy || !f.text.trim()}
                    onClick={() => {
                        setBusy(true);
                        act('patch', `/activities/${x.id}`, { text: f.text.trim(), fixed: f.fixed.trim() || null, ...(f.day !== String(d.id) ? { day_id: Number(f.day) } : {}) }, { onSuccess: onClose, onFinish: () => setBusy(false) });
                    }}
                >
                    Save
                </button>
                <button type="button" className="btn ghost sm" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </div>
    );
}
