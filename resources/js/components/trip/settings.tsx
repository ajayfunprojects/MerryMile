import { useState } from 'react';
import { fd, fmtT, nightsBetween, plural } from '../../lib/util';
import type { Trip } from '../../types';
import { act, Field } from '../ui';
import { DeleteModal } from './header';
import { placesLabel } from './shared';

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
                <Row label="Dates" value={`${fd(t.start, { month: 'short', day: 'numeric' })} to ${fd(t.end, { month: 'short', day: 'numeric', year: 'numeric' })} · ${plural(nightsBetween(t.start, t.end), 'night')}`} />
                <Row label="Places" value={placesLabel(t.dests)} />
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
