import { useState } from 'react';
import { addDays, fd, fmtT, nightsBetween, plural, todayIso } from '../../lib/util';
import type { Trip } from '../../types';
import { act, Field } from '../ui';
import { DatesPicker, PlaceInput } from '../planner/where-when';
import { DeleteModal } from './header';
import { live, placesLabel } from './shared';

/**
 * Trip settings: the things people set once and rarely touch, moved out of the way of daily planning.
 * Everyone sees it (exports are for all); only Trip Admins can change things.
 */
export function SettingsTab({ trip: t }: { trip: Trip }) {
    const [name, setName] = useState(t.name);
    const [busy, setBusy] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const m = t.money;
    const hasFamilies = !!m?.families.some((f) => f.adults.length);
    const open = m ? (m.settleBy === 'family' && hasFamilies ? m.familyTransfers.length : m.transfers.length) : 0;
    return (
        <div className="stack settings">
            <section className="card stack" aria-labelledby="st-trip">
                <h2 id="st-trip">Trip details</h2>
                {t.can.admin ? (
                    <form
                        className="row"
                        style={{ alignItems: 'flex-end' }}
                        onSubmit={(e) => {
                            e.preventDefault();
                            setBusy(true);
                            act('patch', `/trips/${t.id}`, { name }, { onFinish: () => setBusy(false) });
                        }}
                    >
                        <div className="grow" style={{ minWidth: 220 }}>
                            <Field id="st-name" label="Trip name">
                                <input id="st-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
                            </Field>
                        </div>
                        <button className="btn" disabled={busy || !name.trim() || name.trim() === t.name}>
                            Save
                        </button>
                    </form>
                ) : (
                    <Row label="Trip name" value={t.name} />
                )}
                {t.can.admin ? (
                    <DatesPlaces t={t} />
                ) : (
                    <>
                        <Row label="Dates" value={`${fd(t.start, { month: 'short', day: 'numeric' })} to ${fd(t.end, { month: 'short', day: 'numeric', year: 'numeric' })} · ${plural(nightsBetween(t.start, t.end), 'night')}`} />
                        <Row label="Places" value={placesLabel(t.dests)} />
                    </>
                )}
                {t.can.admin ? (
                    <div className="setrow">
                        <div className="grow">
                            <b>First-day arrival deadline</b>
                            <div className="xs muted">Everyone should land by this time on {fd(t.start, { month: 'short', day: 'numeric' })}. Travelers can have their own on Plan › Flights.</div>
                        </div>
                        <div style={{ width: 150 }}>
                            <label className="sr" htmlFor="st-dl">
                                Arrival deadline
                            </label>
                            <input id="st-dl" type="time" defaultValue={t.deadline} onChange={(e) => e.target.value && act('patch', `/trips/${t.id}/deadline`, { deadline: e.target.value })} />
                        </div>
                    </div>
                ) : (
                    <Row label="First-day arrival deadline" value={fmtT(t.deadline)} />
                )}
            </section>

            {m && hasFamilies && (
                <section className="card stack" aria-labelledby="st-money">
                    <h2 id="st-money">Settling up</h2>
                    <div className="setrow">
                        <div className="grow">
                            <b>Settle up by</b>
                            <div className="xs muted">By family: one payment per family, made by its lead adult. Anyone can still switch the view on Settle up.</div>
                        </div>
                        <div className="seg" role="group" aria-label="Settle up by">
                            {(['person', 'family'] as const).map((by) => (
                                <button key={by} type="button" aria-pressed={m.settleBy === by} disabled={!(m.canFamilies && t.can.addExpense)} onClick={() => m.settleBy !== by && act('patch', `/trips/${t.id}/settle-by`, { by })}>
                                    {by === 'person' ? 'Person' : 'Family'}
                                </button>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <section className="card stack" aria-labelledby="st-share">
                <h2 id="st-share">Share and export</h2>
                <div className="row">
                    <a className="btn ghost sm" href={`/trips/${t.id}/print`} target="_blank" rel="noopener">
                        Export PDF
                    </a>
                    {m && (
                        <a className="btn ghost sm" href={`/trips/${t.id}/settle-up`} target="_blank" rel="noopener">
                            Settle-up summary
                        </a>
                    )}
                    <a className="btn ghost sm" href={`/trips/${t.id}/calendar.ics`}>
                        Add to calendar (.ics)
                    </a>
                </div>
            </section>

            {(t.can.admin || t.can.adminRole) && (
                <section className="card stack" aria-labelledby="st-end">
                    <h2 id="st-end">Archive or delete</h2>
                    {t.archived ? (
                        <div className="setrow">
                            <div className="grow">
                                <b>This trip is archived</b>
                                <div className="xs muted">It is read-only. Reopen it to make changes.</div>
                            </div>
                            <button type="button" className="btn ghost sm" onClick={() => act('post', `/trips/${t.id}/unarchive`)}>
                                Reopen trip
                            </button>
                        </div>
                    ) : (
                        t.can.admin && (
                            <div className="setrow">
                                <div className="grow">
                                    <b>Archive trip</b>
                                    <div className="xs muted">Keeps a read-only copy of the plan, expenses and settle-up. {open ? `${plural(open, 'payment')} still open.` : 'Everyone is settled up.'}</div>
                                </div>
                                <button
                                    type="button"
                                    className="btn ghost sm"
                                    onClick={() => {
                                        if (open && !confirm(`${open} ${open === 1 ? 'payment is' : 'payments are'} still needed to settle up. Archived trips are read-only. Archive anyway?`)) return;
                                        act('post', `/trips/${t.id}/archive`);
                                    }}
                                >
                                    Archive
                                </button>
                            </div>
                        )
                    )}
                    {t.can.adminRole && (
                        <div className="setrow">
                            <div className="grow">
                                <b className="neg">Delete trip</b>
                                <div className="xs muted">Removes the trip for everyone. This can’t be undone.</div>
                            </div>
                            <button type="button" className="btn danger sm" onClick={() => setDeleting(true)}>
                                Delete…
                            </button>
                        </div>
                    )}
                </section>
            )}
            {deleting && <DeleteModal trip={t} onClose={() => setDeleting(false)} />}
        </div>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="setrow">
            <div className="grow">
                <b>{label}</b>
            </div>
            <span className="muted sm" style={{ textAlign: 'right' }}>
                {value}
            </span>
        </div>
    );
}

/** What a date change would remove. Mirrors TripDates::impact on the server, which checks again. */
function impact(t: Trip, start: string, nights: number) {
    const shift = nightsBetween(t.start, start) * (start < t.start ? -1 : 1);
    const end = addDays(start, nights);
    const gone = t.days.filter((d) => d.n > nights + 1);
    const stays = t.stays.filter((s) => addDays(s.from, shift) >= end).length;
    const trimmed = t.stays.filter((s) => addDays(s.from, shift) < end && addDays(s.to, shift) > end).length;
    const legs = t.legs.filter((l) => addDays(l.date, shift) > end).length;
    const acts = gone.reduce((n, d) => n + live(d).length, 0);
    const parts = [
        gone.length && plural(gone.length, 'day') + (acts ? ' with ' + (acts === 1 ? '1 activity' : acts + ' activities') : ''),
        stays && plural(stays, 'stay'),
        legs && plural(legs, 'transfer'),
    ].filter(Boolean) as string[];
    const and = (l: string[]) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
    const text = [parts.length ? and(parts) + ' will be removed.' : '', trimmed ? plural(trimmed, 'stay') + ' will be cut short.' : ''].filter(Boolean).join(' ');
    return { shift, text };
}

/** Trip Admins: move the trip, change its length, or change its places. The plan moves with the dates. */
function DatesPlaces({ t }: { t: Trip }) {
    const started = t.start <= todayIso();
    const [w, setW] = useState({ places: t.dests, mode: 'exact' as const, start: t.start, nights: nightsBetween(t.start, t.end) });
    const [busy, setBusy] = useState(false);
    const datesChanged = w.start !== t.start || addDays(w.start, w.nights) !== t.end;
    const placesChanged = w.places.join('|') !== t.dests.join('|');
    const { shift, text } = impact(t, w.start, w.nights);
    const reset = () => setW({ places: t.dests, mode: 'exact', start: t.start, nights: nightsBetween(t.start, t.end) });
    return (
        <div className="setrow stack" style={{ alignItems: 'stretch', gap: 12 }}>
            <div className="fld">
                <label>Dates</label>
                <DatesPicker w={w} exactOnly lockStart={started} onChange={(p) => setW({ ...w, ...p, mode: 'exact' })} />
            </div>
            <PlaceInput label="Places" places={w.places} max={12} onChange={(places) => setW({ ...w, places })} />
            {datesChanged && (
                <div className="note">
                    <span>
                        {shift ? `Days, stays and transfers move ${Math.abs(shift)} ${Math.abs(shift) === 1 ? 'day' : 'days'} ${shift > 0 ? 'later' : 'earlier'}. ` : ''}
                        Flights and expenses don’t move. Everyone gets a note in the chat.
                    </span>
                </div>
            )}
            {datesChanged && text && <div className="warnbox">{text}</div>}
            {(datesChanged || placesChanged) && (
                <div className="row">
                    <button
                        type="button"
                        className={'btn' + (text && datesChanged ? ' danger' : '')}
                        disabled={busy || !w.places.length}
                        onClick={() => {
                            setBusy(true);
                            act('patch', `/trips/${t.id}/dates`, { start: w.start, nights: w.nights, dests: w.places, confirm: !!text }, { onFinish: () => setBusy(false) });
                        }}
                    >
                        {text && datesChanged ? 'Remove and save' : 'Save dates and places'}
                    </button>
                    <button type="button" className="btn ghost" onClick={reset}>
                        Cancel
                    </button>
                </div>
            )}
        </div>
    );
}
