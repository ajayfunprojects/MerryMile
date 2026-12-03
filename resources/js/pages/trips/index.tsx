import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Shell } from '../../components/layout';
import { RouteMap } from '../../components/route-map';
import { SearchButton } from '../../components/search';
import { usd } from '../../components/trip/expenses';
import { toBook } from '../../components/trip/overview';
import { live, placesLabel, Stage, tripStage } from '../../components/trip/shared';
import { BookPanel, HotelIcon } from '../../components/trip/stays';
import { Avs, Chip } from '../../components/ui';
import { D, fd, nightsBetween, plural, todayIso } from '../../lib/util';
import type { SharedProps, Stay, Trip } from '../../types';

const people = (t: Trip) => t.travelers.map((p) => ({ key: p.key, name: p.name }));
const url = (t: Trip, q = '') => `/trips/${t.id}${q ? '?' + q : ''}`;
const range = (t: Trip) => `${fd(t.start, { month: 'short', day: 'numeric' })} to ${fd(t.end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
const daysUntil = (iso: string) => Math.round((D(iso).getTime() - D(todayIso()).getTime()) / 864e5);

type Todo = { title: string; sub: string; action: string; href: string; urgent?: boolean; book?: { t: Trip; s: Stay } };

/** What the signed-in person should do next, across all their trips. Built only from what they may see. */
function attention(trips: Trip[]): Todo[] {
    const out: Todo[] = [];
    trips.forEach((t) => {
        const stage = tripStage(t);
        if (stage === 'archived') return;
        const m = t.money;
        // Money first: what I owe, on trips that are under way or over.
        if (m && stage !== 'planning') {
            const fam = m.settleBy === 'family' && m.families.some((f) => f.adults.length);
            const myFam = m.families.find((f) => f.adults.some((a) => a.id === m.me));
            const pays = fam ? m.familyTransfers : m.transfers;
            pays.filter((x) => (fam && myFam ? ('fromUnit' in x ? x.fromUnit : '') === 'f' + myFam.id : x.from === m.me)).forEach((x) =>
                out.push({ title: `${fam && myFam ? myFam.name + ' owe' : 'You owe'} ${x.toName} ${usd(x.amount)}`, sub: `${t.name} · ${stage === 'ended' ? 'ended ' + fd(t.end, { month: 'short', day: 'numeric' }) : 'so far'}`, action: 'Pay', href: url(t, 'tab=money&view=settle'), urgent: stage === 'ended' }),
            );
        }
        if (stage === 'ended') return;
        const acts = t.days.flatMap(live);
        const me = t.travelers.find((p) => p.isSelf);
        const soon = daysUntil(t.start) <= 14;
        if (me?.canEditFlights && !me.isMinor && !me.flights?.arr) out.push({ title: 'Add your flight', sub: `${t.name} · arrivals due ${fd(t.start, { month: 'short', day: 'numeric' })}`, action: 'Add', href: url(t, 'tab=plan&view=flights'), urgent: soon });
        if (t.can.edit) {
            const sug = acts.filter((x) => x.status === 'suggested').length;
            if (sug) out.push({ title: `${plural(sug, 'suggestion')} to review`, sub: t.name, action: 'Review', href: url(t, 'tab=plan&view=days&filter=suggested') });
            const warn = acts.filter((x) => x.warn);
            if (warn.length) out.push({ title: plural(warn.length, 'warning'), sub: `${t.name} · ${warn[0].warn}`, action: 'See', href: url(t, 'tab=plan&view=days&filter=warn'), urgent: true });
            const unb = toBook(t);
            // Organizers can open the booking sites straight from here: one row per stay, soonest first.
            if (unb.length && t.book) {
                unb.slice(0, 2).forEach((s) => {
                    const n = nightsBetween(s.from, s.to);
                    out.push({ title: `Book: ${s.city}`, sub: `${t.name} · ${fd(s.from, { month: 'short', day: 'numeric' })} to ${fd(s.to, { month: 'short', day: 'numeric' })} · ${n} ${n === 1 ? 'night' : 'nights'}`, action: 'Compare and book', href: url(t, 'tab=plan&view=stays&filter=todo'), urgent: daysUntil(s.from) <= 14, book: { t, s } });
                });
                if (unb.length > 2) out.push({ title: `${plural(unb.length - 2, 'more stay')} to book`, sub: t.name, action: 'See all', href: url(t, 'tab=plan&view=stays&filter=todo') });
            } else if (unb.length) out.push({ title: unb.length === 1 ? '1 stay isn’t booked' : `${unb.length} stays aren’t booked`, sub: `${t.name} · ${unb.map((s) => s.city).slice(0, 3).join(', ')}`, action: 'Book', href: url(t, 'tab=plan&view=stays&filter=todo'), urgent: soon });
            if (t.pending.length) out.push({ title: `${plural(t.pending.length, 'forwarded ticket')} to confirm`, sub: t.name, action: 'Confirm', href: url(t, 'tab=plan&view=flights') });
        }
        if (t.can.admin) {
            const others = t.can.personal ? t.travelers.filter((p) => !p.isSelf && !p.isMinor && !p.flights?.arr) : [];
            if (others.length) out.push({ title: `${plural(others.length, 'traveler')} without flights`, sub: `${t.name} · ${others.map((p) => p.first).slice(0, 3).join(', ')}`, action: 'See', href: url(t, 'tab=plan&view=flights') });
            if (t.invites.length) out.push({ title: `${plural(t.invites.length, 'invite')} not accepted yet`, sub: `${t.name} · ${t.invites.map((i) => i.email).slice(0, 2).join(', ')}`, action: 'People', href: url(t, 'tab=people') });
        }
    });
    return out.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}

function NeedsAttention({ trips }: { trips: Trip[] }) {
    const [all, setAll] = useState(false);
    const [booking, setBooking] = useState<{ t: Trip; s: Stay } | null>(null);
    const items = attention(trips);
    if (!items.length) return null;
    const shown = all ? items : items.slice(0, 5);
    return (
        <section className="card stack" aria-labelledby="att-h">
            <div className="row between">
                <h2 id="att-h">Needs your attention</h2>
                <Chip cls="warn">{items.length}</Chip>
            </div>
            <div>
                {shown.map((x) => (
                    <div key={x.title + x.sub} className={'todo' + (x.book ? ' booktodo' : '')}>
                        {x.book ? (
                            <span className="staycta-ic" aria-hidden="true">
                                <HotelIcon />
                            </span>
                        ) : (
                            <span className={'check' + (x.urgent ? ' urgent' : '')} aria-hidden="true"></span>
                        )}
                        <div className="grow" style={{ minWidth: 0 }}>
                            <b>{x.title}</b>
                            <div className="xs muted">{x.sub}</div>
                        </div>
                        {x.book ? (
                            <button type="button" className="btn coral sm" onClick={() => setBooking(x.book!)}>
                                {x.action}
                            </button>
                        ) : (
                            <Link className={'btn sm' + (x.action === 'Pay' ? '' : ' ghost')} href={x.href}>
                                {x.action}
                            </Link>
                        )}
                    </div>
                ))}
            </div>
            {booking && <BookPanel t={booking.t} s={booking.s} from="home" onClose={() => setBooking(null)} />}
            {items.length > 5 && (
                <button type="button" className="linkish sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(!all)}>
                    {all ? 'Show fewer' : `Show all ${items.length}`}
                </button>
            )}
        </section>
    );
}

function stageChip(t: Trip, stage: Stage): [string, string] {
    if (stage === 'archived') return ['Archived', 'dash'];
    if (stage === 'ended') {
        const m = t.money;
        const open = m ? (m.settleBy === 'family' && m.families.some((f) => f.adults.length) ? m.familyTransfers.length : m.transfers.length) : 0;
        return open ? ['Settle up', 'warn'] : ['Ended', 'dash'];
    }
    if (stage === 'during') return [`Day ${1 - daysUntil(t.start)} of ${nightsBetween(t.start, t.end) + 1}`, 'ok'];
    const n = daysUntil(t.start);
    return [n === 1 ? 'Starts tomorrow' : `Starts in ${n} days`, 'coral'];
}

/** One trip, one line of numbers. Everything else is a click away inside the trip. */
function TripCard({ t }: { t: Trip }) {
    const stage = tripStage(t);
    const [label, cls] = stageChip(t, stage);
    const acts = t.days.flatMap(live);
    const booked = acts.filter((x) => x.status === 'booked').length;
    const stays = t.stays.filter((s) => s.status === 'booked').length;
    const sug = acts.filter((x) => x.status === 'suggested').length;
    const spent = t.money?.expenses.reduce((n, e) => n + e.amount, 0) ?? 0;
    return (
        <Link className="card tripline" href={url(t)} aria-label={`${t.name}, ${label}`}>
            <div className="tripmap" aria-hidden="true">
                <RouteMap trip={t} h={150} />
            </div>
            <div className="grow stack" style={{ gap: 6, minWidth: 0 }}>
                <div className="row">
                    <Chip cls={cls}>{label}</Chip>
                    <span className="muted sm">
                        {range(t)} · {plural(t.travelers.length, 'traveler')}
                    </span>
                </div>
                <h2>{t.name}</h2>
                <div className="muted sm">{placesLabel(t.dests)}</div>
                <div className="summary">
                    {stage === 'planning' || stage === 'during' ? (
                        <>
                            <span>
                                <b>
                                    {booked}/{acts.length}
                                </b>{' '}
                                booked
                            </span>
                            {t.stays.length > 0 && (
                                <span>
                                    <b>
                                        {stays}/{t.stays.length}
                                    </b>{' '}
                                    stays
                                </span>
                            )}
                            {sug > 0 && t.can.edit && (
                                <span>
                                    <b>{sug}</b> to review
                                </span>
                            )}
                        </>
                    ) : null}
                    {t.money && spent > 0 && (
                        <span>
                            <b>{usd(spent)}</b> spent
                        </span>
                    )}
                </div>
            </div>
            <div className="tripside">
                <Avs people={people(t)} />
                <span className="btn sm">Open trip</span>
            </div>
        </Link>
    );
}

export default function TripsIndex({ trips }: { trips: Trip[] }) {
    const user = usePage<SharedProps>().props.auth.user;
    const [loading, setLoading] = useState(false);
    const by = (s: Stage[]) => trips.filter((t) => s.includes(tripStage(t)));
    const now = by(['during']);
    const coming = by(['planning']);
    const earlier = by(['ended', 'archived']).sort((a, b) => b.end.localeCompare(a.end));
    const h = new Date().getHours();
    const hello = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (user ? ', ' + user.name.split(' ')[0] : '') + '.';
    return (
        <Shell active="trips">
            <Head title="Your trips" />
            <main className="stack home">
                <div className="row between">
                    <div>
                        <h1>Your trips</h1>
                        <p className="muted">{hello}</p>
                    </div>
                    <div className="row">
                        {trips.length > 0 && <SearchButton trips={trips} />}
                        <Link className="btn coral" href="/trips/create">
                            New trip
                        </Link>
                    </div>
                </div>
                <NeedsAttention trips={trips} />
                {now.length > 0 && (
                    <>
                        <h2>Happening now</h2>
                        {now.map((t) => (
                            <TripCard key={t.id} t={t} />
                        ))}
                    </>
                )}
                {coming.length > 0 && (
                    <>
                        <h2>Coming up</h2>
                        {coming.map((t) => (
                            <TripCard key={t.id} t={t} />
                        ))}
                    </>
                )}
                <Link className="card" style={{ textDecoration: 'none', color: 'inherit', borderStyle: 'dashed', boxShadow: 'none' }} href="/trips/create">
                    <h2>Start a new trip</h2>
                    <p className="muted sm" style={{ marginTop: 6 }}>
                        Name it, pick a ballpark date range and destinations, then add your group.
                    </p>
                </Link>
                {!trips.length && (
                    <div className="card stack" style={{ boxShadow: 'none' }}>
                        <h3>Want to look around first?</h3>
                        <p className="muted sm">Load the Assam and Meghalaya sample trip with three sample travelers. You can edit or delete it any time.</p>
                        <div>
                            <button
                                className="btn ghost"
                                disabled={loading}
                                onClick={() => {
                                    setLoading(true);
                                    router.post('/sample-trip', {}, { onFinish: () => setLoading(false) });
                                }}
                            >
                                Load the sample trip
                            </button>
                        </div>
                    </div>
                )}
                {earlier.length > 0 && (
                    <>
                        <h2>Earlier</h2>
                        <div className="g2">
                            {earlier.map((t) => {
                                const [label, cls] = stageChip(t, tripStage(t));
                                const spent = t.money?.expenses.reduce((n, e) => n + e.amount, 0) ?? 0;
                                return (
                                    <Link key={t.id} className="card" style={{ textDecoration: 'none', color: 'inherit' }} href={url(t, cls === 'warn' ? 'tab=overview' : '')}>
                                        <div className="row between">
                                            <h3>{t.name}</h3>
                                            <Chip cls={cls}>{label}</Chip>
                                        </div>
                                        <div className="muted sm" style={{ marginTop: 4 }}>
                                            {range(t)} · {plural(t.travelers.length, 'traveler')}
                                            {spent ? ' · ' + usd(spent) + ' spent' : ''}
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </>
                )}
            </main>
        </Shell>
    );
}
