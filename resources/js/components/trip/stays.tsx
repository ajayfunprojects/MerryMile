import { Fragment, useState } from 'react';
import { addDays, D, fd, money, nightsBetween } from '../../lib/util';
import type { Stay, Trip } from '../../types';
import { act, Avs, Chip, Field, Modal, MoreMenu } from '../ui';
import { Who } from './person';
import { OnSubBar } from './subbar';

const SITE_LABEL: Record<string, string> = { roam: 'See hotels and prices', booking: 'Booking.com', expedia: 'Expedia', vrbo: 'Vrbo (homes)' };

/**
 * Find and book a place for a stay on a partner site. Merrymile earns a commission on bookings made this way.
 * Opened from a stay card, the trip Overview or "Needs your attention" (`from` is counted with the click).
 */
export function BookPanel({ t, s, from = 'stay_card', onOpened, onClose }: { t: Trip; s: Stay; from?: 'stay_card' | 'overview' | 'home'; onOpened?: () => void; onClose: () => void }) {
    const nights = nightsBetween(s.from, s.to);
    const g = t.book?.guests[String(s.id)];
    const sites = t.book?.sites ?? [];
    const [main, ...rest] = sites.length > 1 ? sites : ['', ...sites];
    const href = (site: string) => `/go/stay/${s.id}?site=${site}&from=${from}`;
    const open = () => {
        onOpened?.();
        onClose();
    };
    return (
        <Modal label={'Find a place in ' + s.city} onClose={onClose}>
            <div className="stack">
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                    <div>
                        <h2>Find a place in {s.city}</h2>
                        <p className="muted sm">
                            {fd(s.from, { weekday: 'short', month: 'short', day: 'numeric' })} to {fd(s.to, { weekday: 'short', month: 'short', day: 'numeric' })} · {nights} {nights === 1 ? 'night' : 'nights'}
                            {g ? ` · ${g.adults} ${g.adults === 1 ? 'adult' : 'adults'}${g.children ? `, ${g.children} ${g.children === 1 ? 'child' : 'children'}` : ''}` : ''}
                        </p>
                    </div>
                    <button type="button" className="btn ghost sm" onClick={onClose}>
                        Close
                    </button>
                </div>
                {main && (
                    <a className="btn coral" href={href(main)} target="_blank" rel="noopener sponsored" onClick={open}>
                        {SITE_LABEL[main]} ↗
                    </a>
                )}
                <div className="booksites">
                    {rest.map((k) => (
                        <a key={k} className={'btn ' + (main ? 'ghost' : 'coral')} href={href(k)} target="_blank" rel="noopener sponsored" onClick={open}>
                            {main ? SITE_LABEL[k] : 'Search on ' + SITE_LABEL[k]} ↗
                        </a>
                    ))}
                </div>
                <p className="xs muted">
                    Opens in a new tab with your dates and group filled in. Merrymile may earn a commission when you book, at no extra cost to you. We share only the place, dates and number of guests.
                </p>
            </div>
        </Modal>
    );
}

/** After someone opens a booking site: record what they booked. */
function BookedIt({ t, s, onDone }: { t: Trip; s: Stay; onDone: () => void }) {
    const [f, setF] = useState({ name: s.name.endsWith('(to choose)') ? '' : s.name, conf: '', cost: '' });
    const [busy, setBusy] = useState(false);
    if (!t.can.edit) {
        return (
            <div className="bookedit">
                <span className="sm">
                    <b>Booked it?</b> Tell the group in Chat so a Trip Admin or Planner marks it booked.
                </span>
                <button type="button" className="linkish xs" onClick={onDone}>
                    Hide
                </button>
            </div>
        );
    }
    const save = (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const cost = t.can.money && f.cost !== '' ? Number(f.cost) : null;
        act('patch', `/stays/${s.id}`, { name: f.name.trim() || s.name, status: 'booked', conf: f.conf.trim() || null }, {
            onSuccess: () => (cost !== null ? act('patch', `/stays/${s.id}/cost`, { actual: cost }, { onFinish: onDone }) : onDone()),
            onFinish: () => setBusy(false),
        });
    };
    return (
        <form className="bookedit stack" onSubmit={save}>
            <div className="row between">
                <b className="sm">Booked it? Add the details</b>
                <button type="button" className="linkish xs" onClick={onDone}>
                    Not yet
                </button>
            </div>
            <div className="g3">
                <Field id={'bk-n-' + s.id} label="Where you're staying">
                    <input id={'bk-n-' + s.id} value={f.name} placeholder="Hotel or rental name" onChange={(e) => setF({ ...f, name: e.target.value })} />
                </Field>
                <Field id={'bk-c-' + s.id} label="Confirmation number">
                    <input id={'bk-c-' + s.id} value={f.conf} onChange={(e) => setF({ ...f, conf: e.target.value })} />
                </Field>
                {t.can.money && (
                    <Field id={'bk-p-' + s.id} label="Total cost (USD)">
                        <input id={'bk-p-' + s.id} type="number" min="0" step="0.01" inputMode="decimal" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} />
                    </Field>
                )}
            </div>
            <div>
                <button type="submit" className="btn sm" disabled={busy}>
                    Mark booked
                </button>
            </div>
        </form>
    );
}

function StayEditor({ s, onClose }: { s: Stay; onClose: () => void }) {
    const [f, setF] = useState({ name: s.name, kind: s.kind, from: s.from, to: s.to, status: s.status, conf: s.conf || '' });
    return (
        <div className="g3">
            <Field id={'sn-' + s.id} label="Name">
                <input id={'sn-' + s.id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            </Field>
            <Field id={'sf-' + s.id} label="Check in">
                <input id={'sf-' + s.id} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
            </Field>
            <Field id={'st-' + s.id} label="Check out">
                <input id={'st-' + s.id} type="date" value={f.to} min={f.from} onChange={(e) => setF({ ...f, to: e.target.value })} />
            </Field>
            <Field id={'ss-' + s.id} label="Status">
                <select id={'ss-' + s.id} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Stay['status'] })}>
                    <option value="planned">Planned</option>
                    <option value="booked">Booked</option>
                </select>
            </Field>
            <Field id={'sc2-' + s.id} label="Confirmation numbers">
                <input id={'sc2-' + s.id} value={f.conf} onChange={(e) => setF({ ...f, conf: e.target.value })} />
            </Field>
            <div style={{ alignSelf: 'end' }} className="row">
                <button className="btn" onClick={() => act('patch', `/stays/${s.id}`, { ...f, conf: f.conf || null }, { onSuccess: onClose })}>
                    Save
                </button>
                <button className="btn ghost" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </div>
    );
}

/** One stay: a single summary line that opens to show rooms, cost and confirmation. */
export function HotelIcon() {
    return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 20V7" />
            <path d="M3 16h18v4" />
            <path d="M21 16v-3a3 3 0 0 0-3-3h-7v6" />
            <circle cx="7" cy="12" r="2" />
        </svg>
    );
}

function StayCard({ t, s, startOpen = false }: { t: Trip; s: Stay; startOpen?: boolean }) {
    const [open, setOpen] = useState(startOpen);
    const [finding, setFinding] = useState(false);
    const [opened, setOpened] = useState(false);
    const [editing, setEditing] = useState(false);
    const tr = (id: string) => t.travelers.find((p) => String(p.id) === id);
    const nights = nightsBetween(s.from, s.to);
    const menu = t.can.edit
        ? [
              { label: 'Edit details', onSelect: () => (setOpen(true), setEditing(true)) },
              { label: 'Remove stay', danger: true, onSelect: () => confirm('Remove this stay?') && act('delete', `/stays/${s.id}`) },
          ]
        : [];
    return (
        <section className="card stack staycard">
            <div className="row between" style={{ flexWrap: 'nowrap' }}>
                <button type="button" className="staysum" aria-expanded={open} onClick={() => setOpen(!open)}>
                    <span className="dbadge" aria-hidden="true">
                        <small>{D(s.from).toLocaleDateString('en-US', { month: 'short' })}</small>
                        <b>{D(s.from).getDate()}</b>
                    </span>
                    <span style={{ minWidth: 0 }}>
                        <b className="staytitle">{s.name}</b>
                        <span className="muted sm" style={{ display: 'block' }}>
                            {s.city} · {fd(s.from, { month: 'short', day: 'numeric' })} to {fd(s.to, { month: 'short', day: 'numeric' })} · {nights} {nights === 1 ? 'night' : 'nights'} · {s.rooms}{' '}
                            {s.rooms === 1 ? 'room' : 'rooms'}
                        </span>
                    </span>
                    <span className="chev" aria-hidden="true">
                        ›
                    </span>
                </button>
                <div className="row" style={{ flex: 'none', gap: 4 }}>
                    {(s.status === 'booked' || !t.book) && <Chip cls={s.status === 'booked' ? 'ok' : 'dash'}>{s.status === 'booked' ? 'Booked' : 'Planned'}</Chip>}
                    <MoreMenu label={'More for ' + s.name} items={menu} />
                </div>
            </div>
            {s.status !== 'booked' && t.book && !opened && (
                <div className="staycta">
                    <span className="staycta-ic" aria-hidden="true">
                        <HotelIcon />
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                        <b className="sm">Not booked yet</b>
                        <div className="xs muted">
                            Compare places in {s.city} for {nights} {nights === 1 ? 'night' : 'nights'}, with your dates and group filled in.
                        </div>
                    </div>
                    <div className="row staycta-btns">
                        <button type="button" className="btn coral sm" onClick={() => setFinding(true)}>
                            Compare and book
                        </button>
                        {t.can.edit && (
                            <button type="button" className="btn ghost sm" onClick={() => setOpened(true)}>
                                Mark booked
                            </button>
                        )}
                    </div>
                </div>
            )}
            {s.status !== 'booked' && opened && <BookedIt t={t} s={s} onDone={() => setOpened(false)} />}
            {finding && <BookPanel t={t} s={s} onOpened={() => setOpened(true)} onClose={() => setFinding(false)} />}
            {open && (
                <div className="stack">
                    {editing && <StayEditor s={s} onClose={() => setEditing(false)} />}
                    {t.can.personal && (
                        <div className="sm">
                            <span className="muted">Confirmation:</span> {s.conf || 'Not entered'}
                        </div>
                    )}
                    {t.can.personal && (
                        <div className="stack" style={{ gap: 10 }}>
                            <div className="row between">
                                <div>
                                    <h3 className="sm">Who sleeps where</h3>
                                    <p className="xs muted">Priced per room. Move people between rooms to choose who shares.</p>
                                </div>
                                {t.can.edit && (
                                    <button className="btn ghost sm" onClick={() => act('post', `/stays/${s.id}/rooms`)}>
                                        Add a room
                                    </button>
                                )}
                            </div>
                            <div className="rooms">
                                {Array.from({ length: s.rooms }, (_, r) => {
                                    const here = t.travelers.filter((p) => s.assign[String(p.id)] === r);
                                    const others = t.travelers.filter((p) => s.assign[String(p.id)] !== r);
                                    return (
                                        <div key={r} className="room">
                                            <b className="sm">Room {r + 1}</b>
                                            {here.length ? (
                                                <>
                                                    <Avs people={here.map((p) => ({ key: p.key, name: p.name }))} />
                                                    <span className="xs muted">
                                                        {here.map((p, i) => (
                                                            <Fragment key={p.id}>
                                                                {i > 0 && ' and '}
                                                                <Who t={t} id={p.id}>{p.first}</Who>
                                                            </Fragment>
                                                        ))}
                                                    </span>
                                                </>
                                            ) : (
                                                <span className="xs muted">Empty</span>
                                            )}
                                            {t.can.edit && others.length > 0 && (
                                                <select
                                                    className="roomsel"
                                                    aria-label={'Move someone to room ' + (r + 1)}
                                                    value=""
                                                    onChange={(e) => e.target.value && act('patch', `/stays/${s.id}/rooms`, { traveler_id: Number(e.target.value), room: r })}
                                                >
                                                    <option value="">Move here…</option>
                                                    {others.map((p) => (
                                                        <option key={p.id} value={p.id}>
                                                            {p.first}
                                                            {s.assign[String(p.id)] === undefined ? ' (no room yet)' : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            {t.travelers.some((p) => s.assign[String(p.id)] === undefined && tr(String(p.id))) && (
                                <p className="xs muted">
                                    No room yet:{' '}
                                    {t.travelers
                                        .filter((p) => s.assign[String(p.id)] === undefined)
                                        .map((p, i) => (
                                            <Fragment key={p.id}>
                                                {i > 0 && ', '}
                                                <Who t={t} id={p.id}>{p.first}</Who>
                                            </Fragment>
                                        ))}
                                </p>
                            )}
                        </div>
                    )}
                    <div className="cost">
                        {s.actual != null ? (
                            <b>Actual total {money(s.actual)}</b>
                        ) : s.hasActual ? (
                            <b>Actual cost entered</b>
                        ) : (
                            <>
                                <span className="sm">Estimate: [PRICE RANGE] per room per night</span>
                                <span className="xs muted">Disappears when you enter the actual cost.</span>
                            </>
                        )}
                        {t.can.money && (
                            <div className="fld" style={{ marginTop: 8, maxWidth: 280 }}>
                                <label htmlFor={'sc-' + s.id}>Actual total, USD</label>
                                <input
                                    id={'sc-' + s.id}
                                    type="number"
                                    min="0"
                                    defaultValue={s.actual ?? ''}
                                    onBlur={(e) => {
                                        const v = e.target.value === '' ? null : Number(e.target.value);
                                        if (v !== s.actual) act('patch', `/stays/${s.id}/cost`, { actual: v });
                                    }}
                                />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

type StayFilter = 'all' | 'gaps' | 'todo' | 'nocost';

/** Trip nights (by date) that no stay covers, grouped into runs: [first night, number of nights]. */
function gapsOf(t: Trip): [string, number][] {
    const runs: [string, number][] = [];
    for (let i = 0; i < nightsBetween(t.start, t.end); i++) {
        const night = addDays(t.start, i);
        if (t.stays.some((x) => x.from <= night && night < x.to)) continue;
        const last = runs[runs.length - 1];
        if (last && addDays(last[0], last[1]) === night) last[1]++;
        else runs.push([night, 1]);
    }
    return runs;
}

export function StaysTab({ trip: t }: { trip: Trip }) {
    const [city, setCity] = useState('');
    // Links can open a filter, e.g. ?tab=stays&filter=todo from the dashboard.
    const [flt, setFlt] = useState<StayFilter>(() => {
        const q = new URLSearchParams(window.location.search).get('filter');
        return q === 'gaps' || q === 'todo' || q === 'nocost' ? q : 'all';
    });
    const nights = nightsBetween(t.start, t.end);
    const gaps = gapsOf(t);
    const uncovered = gaps.reduce((n, g) => n + g[1], 0);
    const booked = t.stays.filter((x) => x.status === 'booked').length;
    const spent = t.stays.reduce((n, x) => n + (x.actual ?? 0), 0);
    const noCost = t.stays.filter((x) => !x.hasActual);
    const list = flt === 'todo' ? t.stays.filter((x) => x.status !== 'booked') : flt === 'nocost' ? noCost : flt === 'gaps' ? [] : t.stays;
    const pick = (k: StayFilter) => setFlt(flt === k && k !== 'all' ? 'all' : k);
    const note = {
        all: '',
        gaps: uncovered ? `Nights without a stay · ${uncovered} of ${nights}` : 'Every night has a stay.',
        todo: `Stays still to book · ${list.length} of ${t.stays.length}`,
        nocost: `Stays without an actual cost · ${list.length} of ${t.stays.length}`,
    }[flt];
    return (
        <div className="stack">
            <OnSubBar>
                <div className="stats" role="group" aria-label="Show stays">
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'all'} onClick={() => pick('all')}>
                        <b>{t.stays.length}</b>
                        <span>Stays · all</span>
                    </button>
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'gaps'} onClick={() => pick('gaps')}>
                        <b className={uncovered ? 'neg' : ''}>
                            {nights - uncovered}/{nights}
                        </b>
                        <span>{uncovered ? 'Nights covered · see gaps' : 'Nights covered'}</span>
                    </button>
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'todo'} disabled={!t.stays.length} onClick={() => pick('todo')}>
                        <b>
                            {booked}/{t.stays.length}
                        </b>
                        <span>{booked < t.stays.length ? 'Booked · see the rest' : 'Booked'}</span>
                    </button>
                    <button type="button" className="stat statbtn" aria-pressed={flt === 'nocost'} disabled={!t.can.money || !t.stays.length} onClick={() => pick('nocost')}>
                        <b>{t.can.money ? money(spent) || '$0' : 'Hidden'}</b>
                        <span>{t.can.money && noCost.length ? `Actual cost · ${noCost.length} to enter` : 'Actual cost entered'}</span>
                    </button>
                </div>
            </OnSubBar>
            {flt !== 'all' && (
                <div className="row between sm">
                    <span className="muted">{note}</span>
                    <button type="button" className="linkish xs" onClick={() => setFlt('all')}>
                        Show all
                    </button>
                </div>
            )}
            {flt === 'gaps' && gaps.length > 0 && (
                <div className="card stack">
                    {gaps.map(([first, n]) => (
                        <div key={first} className="row between sm">
                            <span>
                                <b>{fd(first, { weekday: 'short', month: 'short', day: 'numeric' })}</b>
                                {n > 1 ? ' to ' + fd(addDays(first, n), { weekday: 'short', month: 'short', day: 'numeric' }) : ''}
                            </span>
                            <span className="muted">
                                {n} {n === 1 ? 'night' : 'nights'} without a stay
                            </span>
                        </div>
                    ))}
                    {t.can.edit && <p className="xs muted">Add a stay below to cover these nights.</p>}
                </div>
            )}
            {list.map((s) => (
                <StayCard key={s.id + flt} t={t} s={s} startOpen={flt === 'nocost'} />
            ))}
            {flt !== 'all' && flt !== 'gaps' && !list.length && <div className="card muted">Nothing here.</div>}
            {!t.stays.length && <div className="card muted">No stays yet.</div>}
            {t.can.edit && (
                <div className="card row">
                    <div className="grow fld">
                        <label htmlFor="ns">Add a stay (city)</label>
                        <input id="ns" value={city} placeholder="City" onChange={(e) => setCity(e.target.value)} />
                    </div>
                    <button
                        className="btn coral"
                        style={{ alignSelf: 'flex-end' }}
                        disabled={!city.trim()}
                        onClick={() => act('post', `/trips/${t.id}/stays`, { city: city.trim(), name: `Stay in ${city.trim()} (to choose)` }, { onSuccess: () => setCity('') })}
                    >
                        Add and find places
                    </button>
                    <button
                        className="btn ghost"
                        style={{ alignSelf: 'flex-end' }}
                        disabled={!city.trim()}
                        onClick={() => {
                            const name = prompt('Hotel or rental name');
                            if (name) act('post', `/trips/${t.id}/stays`, { city: city.trim(), name }, { onSuccess: () => setCity('') });
                        }}
                    >
                        I already have one
                    </button>
                </div>
            )}
        </div>
    );
}
