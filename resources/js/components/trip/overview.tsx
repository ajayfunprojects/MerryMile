import { useState } from 'react';
import { addDays, fd, fmtT, nightsBetween, plural, todayIso } from '../../lib/util';
import type { Day, Money, Stay, Trip } from '../../types';
import { act, Chip } from '../ui';
import { PayWith, usd } from './expenses';
import { Who } from './person';
import { Go, live, tripStage } from './shared';
import { BookPanel, HotelIcon } from './stays';

/**
 * A trip's front page. It changes with the trip's stage: a "Before you go" checklist while
 * planning, a light view of today during the trip, and settling up once it has ended.
 */
export function OverviewTab({ trip: t, go }: { trip: Trip; go: Go }) {
    const stage = tripStage(t);
    return (
        <div className="stack">
            <Summary t={t} go={go} />
            {stage === 'ended' && t.money ? <WrapUp t={t} m={t.money} go={go} /> : null}
            {stage === 'during' ? <During t={t} go={go} /> : null}
            {stage === 'planning' || ((stage === 'ended' || stage === 'archived') && !t.money) ? <Planning t={t} go={go} /> : null}
            {stage === 'archived' && t.money ? <WrapUp t={t} m={t.money} go={go} /> : null}
        </div>
    );
}

/** One clickable line instead of a row of tiles. */
function Summary({ t, go }: { t: Trip; go: Go }) {
    const acts = t.days.flatMap(live);
    const booked = acts.filter((x) => x.status === 'booked').length;
    const staysBooked = t.stays.filter((s) => s.status === 'booked').length;
    const adults = t.travelers.filter((p) => !p.isMinor);
    const withFlights = adults.filter((p) => p.flights?.arr).length;
    const spent = t.money?.expenses.reduce((n, e) => n + e.amount, 0) ?? 0;
    return (
        <nav className="summaryline" aria-label="Trip at a glance">
            <button type="button" onClick={() => go('plan', 'activities', { filter: 'booked' })}>
                <b>
                    {booked}/{acts.length}
                </b>{' '}
                activities booked
            </button>
            {t.stays.length > 0 && (
                <button type="button" onClick={() => go('plan', 'stays')}>
                    <b>
                        {staysBooked}/{t.stays.length}
                    </b>{' '}
                    stays booked
                </button>
            )}
            {t.can.personal && adults.length > 0 && (
                <button type="button" onClick={() => go('plan', 'flights')}>
                    <b>
                        {withFlights}/{adults.length}
                    </b>{' '}
                    flights added
                </button>
            )}
            {t.money && (
                <button type="button" onClick={() => go('money', 'expenses')}>
                    <b>{usd(spent)}</b> spent together
                </button>
            )}
        </nav>
    );
}

/** In family settle-up a payment's side can be a whole family, which has no profile to open. */
const fam = (x: object, side: 'from' | 'to') => String((x as Record<string, unknown>)[side + 'Unit'] ?? '').startsWith('f');

type Todo = { done: boolean; title: string; sub?: string; action?: string; run?: () => void; book?: boolean };

/** Unbooked stays, soonest first. Organizers get a booking button for each (up to `max`). */
export const toBook = (t: Trip) => t.stays.filter((s) => s.status !== 'booked').sort((a, b) => a.from.localeCompare(b.from));
const stayDates = (s: Stay) => {
    const n = nightsBetween(s.from, s.to);
    return `${fd(s.from, { month: 'short', day: 'numeric' })} to ${fd(s.to, { month: 'short', day: 'numeric' })} · ${n} ${n === 1 ? 'night' : 'nights'}`;
};

function Planning({ t, go }: { t: Trip; go: Go }) {
    const acts = t.days.flatMap(live);
    const sug = acts.filter((x) => x.status === 'suggested');
    const warns = acts.filter((x) => x.warn);
    const unbooked = t.stays.filter((s) => s.status !== 'booked');
    const noFlight = t.can.personal ? t.travelers.filter((p) => !p.isMinor && !p.flights?.arr) : [];
    const names = (l: { first: string }[]) => (l.length <= 2 ? l.map((p) => p.first).join(' and ') : `${l[0].first}, ${l[1].first} and ${l.length - 2} more`);
    const families = t.money?.families.some((f) => f.adults.length) ?? false;
    const adults = t.travelers.filter((p) => !p.isMinor).length;

    const [booking, setBooking] = useState<Stay | null>(null);
    // Organizers can open the booking sites right here, one stay at a time.
    const bookHere = !!t.book && t.can.edit;
    const bookRows: Todo[] = bookHere
        ? [
              ...toBook(t)
                  .slice(0, 3)
                  .map((s) => ({ done: false, title: `Book: ${s.city}`, sub: stayDates(s), action: 'Compare and book', run: () => setBooking(s), book: true })),
              ...(unbooked.length > 3 ? [{ done: false, title: `${plural(unbooked.length - 3, 'more stay')} to book`, action: 'See all', run: () => go('plan', 'stays', { filter: 'todo' }) }] : []),
          ]
        : [];
    const todos: Todo[] = [
        ...bookRows,
        bookHere && unbooked.length
            ? null
            : unbooked.length
            ? { done: false, title: unbooked.length === 1 ? '1 stay isn’t booked' : `${unbooked.length} stays aren’t booked`, sub: unbooked.slice(0, 2).map((s) => `${s.city}, ${fd(s.from, { month: 'short', day: 'numeric' })} – ${fd(s.to, { month: 'short', day: 'numeric' })}`).join(' · '), action: t.can.edit ? 'Book' : 'See', run: () => go('plan', 'stays', { filter: 'todo' }) }
            : { done: t.stays.length > 0, title: t.stays.length ? 'All stays booked' : 'No stays added yet', action: t.stays.length || !t.can.edit ? undefined : 'Add a stay', run: () => go('plan', 'stays') },
        noFlight.length
            ? { done: false, title: `${names(noFlight)} ${noFlight.length === 1 ? 'hasn’t' : 'haven’t'} added flights`, sub: `Arrivals due by ${fmtT(t.deadline)} on ${fd(t.start, { month: 'short', day: 'numeric' })}`, action: 'Flights', run: () => go('plan', 'flights') }
            : { done: t.can.personal, title: 'Everyone’s flights are in' },
        sug.length ? { done: false, title: `${plural(sug.length, 'suggestion')} to review`, action: 'Review', run: () => go('plan', 'days', { filter: 'suggested' }) } : { done: true, title: 'No suggestions waiting' },
        ...(warns.length ? [{ done: false, title: plural(warns.length, 'warning'), sub: warns[0].warn ?? undefined, action: 'See', run: () => go('plan', 'days', { filter: 'warn' }) }] : []),
        ...(t.pending.length ? [{ done: false, title: `${plural(t.pending.length, 'forwarded ticket')} to confirm`, action: 'Confirm', run: () => go('plan', 'flights') }] : []),
        ...(t.invites.length ? [{ done: false, title: `${plural(t.invites.length, 'invite')} not accepted yet`, sub: t.invites.map((i) => i.email).slice(0, 2).join(', '), action: 'People', run: () => go('people') }] : []),
        ...(t.money?.canFamilies && !families && adults >= 4 ? [{ done: false, title: 'Set up families for settling up', sub: 'Optional · one payment per family at the end', action: 'Set up', run: () => go('people') }] : []),
    ].filter((x): x is Todo => x !== null);
    const open = todos.filter((x) => !x.done);
    const done = todos.filter((x) => x.done);
    const pct = Math.round((done.length / Math.max(1, todos.length)) * 100);
    const first = t.days[0];

    return (
        <div className="ovgrid">
            <section className="card stack" aria-labelledby="todo-h">
                <div className="row between">
                    <h2 id="todo-h">{tripStage(t) === 'planning' ? 'Before you go' : 'Trip checklist'}</h2>
                    <span className="muted sm">
                        {done.length} of {todos.length} ready
                    </span>
                </div>
                <div className="bar" aria-hidden="true">
                    <i style={{ width: pct + '%' }}></i>
                </div>
                <div>
                    {open.map((x) => (
                        <div key={x.title + (x.sub ?? '')} className={'todo' + (x.book ? ' booktodo' : '')}>
                            {x.book ? (
                                <span className="staycta-ic" aria-hidden="true">
                                    <HotelIcon />
                                </span>
                            ) : (
                                <span className="check" aria-hidden="true"></span>
                            )}
                            <div className="grow" style={{ minWidth: 0 }}>
                                <b>{x.title}</b>
                                {x.sub && <div className="xs muted">{x.sub}</div>}
                            </div>
                            {x.action && x.run && (
                                <button type="button" className={'btn sm ' + (x.book ? 'coral' : 'ghost')} onClick={x.run}>
                                    {x.action}
                                </button>
                            )}
                        </div>
                    ))}
                    {done.length > 0 && (
                        <div className="todo">
                            <span className="check done" aria-hidden="true">
                                ✓
                            </span>
                            <div className="grow muted sm">{done.map((x) => x.title).join(' · ')}</div>
                        </div>
                    )}
                    {!open.length && <p className="sm muted">Everything is ready. Enjoy the trip!</p>}
                </div>
            </section>
            {booking && <BookPanel t={t} s={booking} from="overview" onClose={() => setBooking(null)} />}
            <div className="stack">
                {first && <DayCard t={t} d={first} label={`Day 1 · ${fd(first.date, { weekday: 'short', month: 'short', day: 'numeric' })}`} go={go} />}
                <ChatPeek t={t} go={go} />
            </div>
        </div>
    );
}

function During({ t, go }: { t: Trip; go: Go }) {
    const today = t.days.find((d) => d.date === todayIso());
    const tomorrow = t.days.find((d) => d.date === addDays(todayIso(), 1));
    const mine = t.money?.balances.find((b) => b.id === t.money?.me);
    return (
        <div className="stack">
            <div className="row" role="group" aria-label="Quick actions">
                {t.money && t.can.addExpense && (
                    <button type="button" className="btn coral" onClick={() => go('money', 'expenses', { add: 'expense' })}>
                        + Add expense
                    </button>
                )}
                {t.can.chat && (
                    <button type="button" className="btn ghost" onClick={() => go('chat')}>
                        Message the group
                    </button>
                )}
            </div>
            <div className="ovgrid">
                {today ? <DayCard t={t} d={today} label={'Today · ' + (today.title || fd(today.date, { weekday: 'long' }))} go={go} showStay /> : <div className="card muted">No plan for today.</div>}
                <div className="stack">
                    {mine && (
                        <section className="card stack" aria-labelledby="ms-h">
                            <div className="row between">
                                <h2 id="ms-h">Money so far</h2>
                                <button type="button" className="linkish sm" onClick={() => go('money', 'expenses')}>
                                    Details
                                </button>
                            </div>
                            <div className="row between">
                                <span className="muted">{mine.balance > 0 ? 'You get back' : mine.balance < 0 ? 'You owe' : 'You are settled'}</span>
                                <b className={'bignum ' + (mine.balance > 0 ? 'pos' : mine.balance < 0 ? 'neg' : '')}>{usd(Math.abs(mine.balance))}</b>
                            </div>
                        </section>
                    )}
                    {tomorrow && <DayCard t={t} d={tomorrow} label={'Tomorrow · ' + (tomorrow.title || '')} go={go} compact />}
                    <ChatPeek t={t} go={go} />
                </div>
            </div>
        </div>
    );
}

/** After the trip: what I owe or am owed, with Pay buttons, then the group's progress. */
function WrapUp({ t, m, go }: { t: Trip; m: Money; go: Go }) {
    const byFamily = m.settleBy === 'family' && m.families.some((f) => f.adults.length);
    const myFam = m.families.find((f) => f.adults.some((a) => a.id === m.me));
    const pays = byFamily ? m.familyTransfers : m.transfers;
    const isMe = (unit: string | undefined, id: number) => (byFamily && myFam ? unit === 'f' + myFam.id || id === m.me : id === m.me);
    const iPay = pays.filter((x) => isMe('fromUnit' in x ? (x.fromUnit as string) : undefined, x.from));
    const iGet = pays.filter((x) => isMe('toUnit' in x ? (x.toUnit as string) : undefined, x.to));
    const made = m.payments.length;
    const total = made + pays.length;
    return (
        <div className="ovgrid">
            <section className="card stack settlehero" aria-labelledby="settle-h">
                <span className="eyebrow">Settle up</span>
                {iPay.length > 0 ? (
                    iPay.map((x) => (
                        <div key={x.from + '-' + x.to} className="stack" style={{ gap: 12 }}>
                            <h2 id="settle-h" className="bigline">
                                {byFamily && myFam ? `${myFam.name} owe` : 'You owe'} {fam(x, 'to') ? x.toName : <Who t={t} id={x.to}>{x.toName}</Who>} <span className="neg">{usd(x.amount)}</span>
                            </h2>
                            {x.pay.length > 0 ? <PayWith options={x.pay} to={x.toName} /> : <p className="sm muted">{x.toName} hasn’t added payment details. Pay them your usual way.</p>}
                            {x.canMark && t.can.addExpense && (
                                <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => act('post', `/trips/${t.id}/settlements`, { from: x.from, to: x.to, amount: (x.amount / 100).toFixed(2) })}>
                                    I’ve paid · mark as paid
                                </button>
                            )}
                        </div>
                    ))
                ) : iGet.length > 0 ? (
                    <>
                        <h2 id="settle-h" className="bigline">
                            You get back <span className="pos">{usd(iGet.reduce((n, x) => n + x.amount, 0))}</span>
                        </h2>
                        <p className="sm muted">From{' '}
                            {iGet.map((x, i) => (
                                <span key={x.from}>
                                    {i > 0 && ', '}
                                    {fam(x, 'from') ? x.fromName : <Who t={t} id={x.from}>{x.fromName}</Who>}
                                </span>
                            ))}
                            . They see your payment details on their own Settle up.</p>
                        {m.myPayDetails === false && (
                            <a className="btn ghost sm" style={{ alignSelf: 'flex-start' }} href={`/travelers/${m.me}`}>
                                Add how people can pay you back
                            </a>
                        )}
                    </>
                ) : (
                    <h2 id="settle-h" className="bigline">
                        {pays.length ? 'You’re all square' : 'Everyone is settled up'}
                    </h2>
                )}
                <button type="button" className="linkish sm" style={{ alignSelf: 'flex-start' }} onClick={() => go('money', 'settle')}>
                    See the full breakdown
                </button>
            </section>
            <div className="stack">
                <section className="card stack" aria-labelledby="grp-h">
                    <div className="row between">
                        <h2 id="grp-h">The whole group</h2>
                        <span className="muted sm">
                            {made} of {total} paid
                        </span>
                    </div>
                    <div className="bar" aria-hidden="true">
                        <i style={{ width: (total ? Math.round((made / total) * 100) : 100) + '%' }}></i>
                    </div>
                    {pays.slice(0, 5).map((x) => (
                        <div key={'o' + x.from + x.to} className="todo">
                            <div className="grow sm">
                                {x.from === m.me ? 'You pay' : fam(x, 'from') ? `${x.fromName} pay` : <><Who t={t} id={x.from}>{x.fromName}</Who> pays</>} {x.to === m.me ? 'you' : fam(x, 'to') ? x.toName : <Who t={t} id={x.to}>{x.toName}</Who>}
                            </div>
                            <b>{usd(x.amount)}</b>
                            <Chip cls="warn">Open</Chip>
                        </div>
                    ))}
                </section>
                <section className="card stack" aria-labelledby="done-h">
                    <h2 id="done-h">When everyone’s square</h2>
                    <p className="sm muted">Archiving keeps a read-only copy of the plan, the expenses and the settle-up summary.</p>
                    <div className="row">
                        <a className="btn ghost sm" href={`/trips/${t.id}/settle-up`} target="_blank" rel="noopener">
                            Print summary
                        </a>
                        {t.can.admin && (
                            <button type="button" className="btn ghost sm" disabled={pays.length > 0} title={pays.length ? 'Archive once every payment is made' : undefined} onClick={() => act('post', `/trips/${t.id}/archive`)}>
                                Archive trip
                            </button>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
}

function DayCard({ t, d, label, go, showStay, compact }: { t: Trip; d: Day; label: string; go: Go; showStay?: boolean; compact?: boolean }) {
    const items = live(d);
    return (
        <section className="card stack" aria-label={label}>
            <div className="row between">
                <h2>{label}</h2>
                <button type="button" className="linkish sm" onClick={() => go('plan', 'days')}>
                    {compact ? 'Plan' : 'See the plan'}
                </button>
            </div>
            {compact ? (
                <p className="sm muted">{items.length ? items.map((x) => x.text).slice(0, 3).join(' · ') : 'Nothing planned yet.'}</p>
            ) : (
                <div>
                    {items.length ? (
                        items.map((x) => (
                            <div key={x.id} className="todo">
                                <span className={'dot ' + x.status} aria-hidden="true"></span>
                                <div className="grow sm">
                                    {x.fixed && <b>{x.fixed} · </b>}
                                    {x.text}
                                    {x.status === 'suggested' && <span className="xs muted"> · suggested</span>}
                                </div>
                                {x.status === 'booked' && <Chip cls="ok">Booked</Chip>}
                            </div>
                        ))
                    ) : (
                        <p className="sm muted">Nothing planned yet.</p>
                    )}
                </div>
            )}
            {(showStay || !compact) && d.stay && (
                <div className="tonight">
                    <b>{showStay ? 'Tonight: ' : 'Sleep: '}</b>
                    {d.stay}
                </div>
            )}
            {!t.days.length && <p className="sm muted">No days yet.</p>}
        </section>
    );
}

function ChatPeek({ t, go }: { t: Trip; go: Go }) {
    const recent = t.chat.filter((c) => !c.sys && c.text).slice(-2);
    if (!t.can.chat && !recent.length) return null;
    return (
        <section className="card stack" aria-labelledby="chat-h">
            <div className="row between">
                <h2 id="chat-h">Group chat</h2>
                <button type="button" className="linkish sm" onClick={() => go('chat')}>
                    Open
                </button>
            </div>
            {recent.length ? (
                recent.map((c) => (
                    <div key={c.id} className="sm chatpeek">
                        <b>
                            <Who t={t} id={c.who?.key}>{c.who?.name.split(' ')[0]}</Who>
                        </b> <span className="muted">{c.text}</span>
                    </div>
                ))
            ) : (
                <p className="sm muted">No messages yet. Say hello to the group.</p>
            )}
        </section>
    );
}
