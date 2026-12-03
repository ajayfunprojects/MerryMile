import { Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { MarketingShell } from '../components/marketing';

/**
 * The public home page: what Merrymile does, and that it is free. Signed-in people go straight to their trips.
 * Everything shown in the small previews is made-up sample content, not anyone's data.
 */

function Av({ c, children }: { c: number; children: string }) {
    return <span className={'av c' + c}>{children}</span>;
}

function Tick({ children }: { children: ReactNode }) {
    return (
        <li>
            <span className="mk-tick" aria-hidden="true">
                ✓
            </span>
            <span>{children}</span>
        </li>
    );
}

function Feature({ n, kicker, title, text, points, flip, children }: { n: number; kicker: string; title: string; text: string; points: string[]; flip?: boolean; children: ReactNode }) {
    return (
        <section className={'mk-feature' + (flip ? ' flip' : '')} aria-labelledby={'f' + n}>
            <div className="mk-copy">
                <span className="mk-kicker">
                    <b>{String(n).padStart(2, '0')}</b> {kicker}
                </span>
                <h2 id={'f' + n}>{title}</h2>
                <p className="mk-lead">{text}</p>
                <ul className="mk-ticks">
                    {points.map((p) => (
                        <Tick key={p}>{p}</Tick>
                    ))}
                </ul>
            </div>
            <div className="mk-visual" aria-hidden="true">
                {children}
            </div>
        </section>
    );
}

const Cta = ({ big }: { big?: boolean }) => (
    <div className="mk-ctas">
        <Link className={'btn coral' + (big ? ' mk-big' : '')} href="/register">
            Create your free account
        </Link>
        <Link className={'btn ghost' + (big ? ' mk-big' : '')} href="/login">
            Sign in
        </Link>
    </div>
);

/** The trip, start to finish: the one-stop promise under the hero. */
const STAGES: [string, string][] = [
    ['Research', 'AI ideas for places and things to do, matched to everyone’s interests, ages and needs.'],
    ['Plan', 'A day-by-day itinerary the whole group can see, with quick polls for the big decisions.'],
    ['Book', 'Compare hotels and homes with your dates and group filled in, and track what’s left to book.'],
    ['Travel', 'Everyone’s flights and arrivals, who sleeps where, and the group chat, on any phone.'],
    ['Settle up', 'Log shared costs, split them fairly, and pay each other back with the apps you already use.'],
];

export default function Welcome() {
    return (
        <MarketingShell>
            <Head title="Merrymile: your free AI travel assistant for group trips">
                <meta
                    name="description"
                    content="Merrymile is a free AI travel assistant for group trips: research and plan the days, book stays, follow everyone's flights, chat, and split the costs, all in one app."
                />
            </Head>
            <main>
                <section className="mk-hero">
                    <div className="mk-copy">
                        <div className="row mk-badges">
                            <span className="mk-ai">AI travel assistant</span>
                            <span className="mk-free">100% free</span>
                        </div>
                        <h1>Your AI travel assistant for the whole trip.</h1>
                        <p className="mk-lead">
                            One app from first idea to final settle-up. Merrymile drafts the plan around your group’s interests, ages and needs, helps you book the stays, keeps everyone’s flights and chat
                            together, and splits the costs when you’re home.
                        </p>
                        <Cta big />
                        <ul className="mk-pills">
                            <li>No subscription</li>
                            <li>No credit card</li>
                            <li>Invite your whole group free</li>
                        </ul>
                    </div>
                    <div className="mk-visual" aria-hidden="true">
                        <div className="mk-mock mk-aimock">
                            <div className="row between">
                                <span className="mk-ailabel">
                                    <span className="mk-spark">✦</span> Merrymile AI
                                </span>
                                <span className="chip ok">Plan drafted</span>
                            </div>
                            <div className="mk-ask">Lisbon and the Algarve, Jun 12 to 21. Seven of us, two kids. We love food, beaches and easy walks.</div>
                            <div className="mk-aiday">
                                <span className="mk-dn">Day 1</span>
                                <span className="grow">
                                    <b>Lisbon</b>
                                    <span className="xs muted">Alfama food walk · Tram 28 · Sunset at Miradouro</span>
                                </span>
                            </div>
                            <div className="mk-aiday">
                                <span className="mk-dn">Day 4</span>
                                <span className="grow">
                                    <b>Sintra</b>
                                    <span className="xs muted">Pena Palace by shuttle · Picnic lunch · Cabo da Roca</span>
                                </span>
                            </div>
                            <div className="mk-aiday">
                                <span className="mk-dn">Day 7</span>
                                <span className="grow">
                                    <b>Lagos</b>
                                    <span className="xs muted">Beach morning · Boat to Ponta da Piedade</span>
                                </span>
                            </div>
                            <span className="xs muted">Planned around: 2 kids under 10 · 1 vegetarian · gentle pace</span>
                            <div className="row">
                                <span className="btn sm">Add to our plan</span>
                                <span className="btn ghost sm">Try another idea</span>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="mk-journey" aria-labelledby="journey">
                    <div className="mk-journey-head">
                        <span className="mk-kicker">One app, the whole trip</span>
                        <h2 id="journey">From first idea to final settle-up</h2>
                        <p className="mk-lead">
                            Stop juggling spreadsheets, group chats, booking tabs and IOU notes. Merrymile covers every step of the trip, for everyone in the group.
                        </p>
                    </div>
                    <ol className="mk-stages">
                        {STAGES.map(([title, text], i) => (
                            <li key={title}>
                                <span className="mk-stage-n">{i + 1}</span>
                                <b>{title}</b>
                                <span className="mk-stage-d">{text}</span>
                            </li>
                        ))}
                    </ol>
                </section>

                <Feature
                    n={1}
                    kicker="Plan the days"
                    title="An itinerary the whole group can see"
                    text="Lay out each day, add activities with times, and keep a checklist of what still needs booking. Stuck for ideas? Merrymile suggests days that fit your group's interests, ages and needs."
                    points={['Day-by-day plan with times, places and booking status', 'Smart suggestions you review before they go in', 'Export a PDF or add the trip to your calendar']}
                >
                    <div className="mk-mock">
                        <div className="mk-dayhead">
                            <span className="dbadge">
                                <small>JUN</small>
                                <b>14</b>
                            </span>
                            <div>
                                <b>Day 3 · Sintra</b>
                                <div className="xs muted">Sleep: Quinta in Sintra</div>
                            </div>
                        </div>
                        <div className="mk-act">
                            <span className="dot ok" />
                            <span className="grow">Pena Palace, 9:30 AM</span>
                            <span className="chip ok">Booked</span>
                        </div>
                        <div className="mk-act">
                            <span className="dot" />
                            <span className="grow">Lunch in the old town</span>
                            <span className="chip dash">To book</span>
                        </div>
                        <div className="mk-act mk-sug">
                            <span className="mk-spark">✦</span>
                            <span className="grow">
                                Suggestion: Cabo da Roca at sunset
                                <span className="xs muted" style={{ display: 'block' }}>
                                    Matches: nature, photography · easy walk
                                </span>
                            </span>
                            <span className="btn sm">Add</span>
                        </div>
                    </div>
                </Feature>

                <Feature
                    flip
                    n={2}
                    kicker="Flights and arrivals"
                    title="Know who lands when"
                    text="Each traveler adds their own flights. Everyone sees the arrivals side by side, so you know who can make the first dinner and who needs a ride from the airport."
                    points={['Arrivals and departures for the whole group', 'Set a first-day deadline and spot late arrivals early', 'Parents add flights for their kids']}
                >
                    <div className="mk-mock">
                        <b className="sm">Arrivals · Fri, Jun 12</b>
                        {[
                            ['MA', 0, 'TP 210', '10:40 AM', 22, 'ok'],
                            ['JL', 1, 'UA 64', '1:15 PM', 48, 'ok'],
                            ['SR', 2, 'BA 500', '4:55 PM', 86, 'late'],
                        ].map(([who, c, fl, t, pct, st]) => (
                            <div key={String(who)} className="mk-arr">
                                <Av c={Number(c)}>{String(who)}</Av>
                                <div className="grow">
                                    <div className="row between xs">
                                        <b>{fl}</b>
                                        <span className={st === 'late' ? 'mk-warn' : 'muted'}>{st === 'late' ? t + ' · after 4 PM deadline' : t}</span>
                                    </div>
                                    <div className="mk-bar">
                                        <span style={{ width: pct + '%' }} className={st === 'late' ? 'late' : ''} />
                                        <i style={{ left: '78%' }} />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </Feature>

                <Feature
                    n={3}
                    kicker="Stays and rooms"
                    title="Every night covered, every bed sorted"
                    text="See which nights still need a place, compare hotels and homes with your dates and group filled in, then decide who shares which room."
                    points={['Spot nights without a stay at a glance', 'Compare places on top booking sites in one tap', 'Assign rooms so everyone knows where they sleep']}
                >
                    <div className="mk-mock">
                        <div className="row between">
                            <div>
                                <b>Stay in Lagos</b>
                                <div className="xs muted">Jun 17 to Jun 21 · 4 nights · 3 rooms</div>
                            </div>
                        </div>
                        <div className="staycta">
                            <span className="staycta-ic">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3 20V7" />
                                    <path d="M3 16h18v4" />
                                    <path d="M21 16v-3a3 3 0 0 0-3-3h-7v6" />
                                    <circle cx="7" cy="12" r="2" />
                                </svg>
                            </span>
                            <div className="grow">
                                <b className="sm">Not booked yet</b>
                                <div className="xs muted">Compare places for 7 travelers</div>
                            </div>
                            <span className="btn coral sm">Compare and book</span>
                        </div>
                        <div className="mk-rooms">
                            {[
                                ['Room 1', ['MA', 'PK']],
                                ['Room 2', ['JL', 'SR']],
                                ['Room 3', ['TO', 'AN', 'LI']],
                            ].map(([r, ppl]) => (
                                <div key={String(r)} className="room">
                                    <b className="xs">{String(r)}</b>
                                    <span className="avs">
                                        {(ppl as string[]).map((p, i) => (
                                            <Av key={p} c={i}>
                                                {p}
                                            </Av>
                                        ))}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </Feature>

                <Feature
                    flip
                    n={4}
                    kicker="Shared costs"
                    title="Split costs fairly. Settle up in one tap."
                    text="Log who paid for what and Merrymile works out who owes whom, down to the cent. Settle as individuals or as families, with kids' shares going to their parents."
                    points={['Split evenly or by exact amounts, always adding up to the cent', 'Settle up with Venmo, PayPal, Zelle, Cash App, Revolut or Wise', 'Import expenses from a spreadsheet']}
                >
                    <div className="mk-mock">
                        <div className="mk-exp">
                            <span className="mk-cat">FD</span>
                            <div className="grow">
                                <b className="sm">Seafood dinner</b>
                                <div className="xs muted">Food & drinks · Jordan paid · split 7 ways</div>
                            </div>
                            <b>$315.00</b>
                        </div>
                        <div className="mk-exp">
                            <span className="mk-cat">TR</span>
                            <div className="grow">
                                <b className="sm">Van to Lagos</b>
                                <div className="xs muted">Transport · Maya paid · split 7 ways</div>
                            </div>
                            <b>$182.00</b>
                        </div>
                        <div className="mk-settle">
                            <span className="sm">
                                <b>Sam owes Jordan $45.00</b>
                            </span>
                            <span className="btn sm">Pay with Venmo</span>
                        </div>
                    </div>
                </Feature>

                <Feature
                    n={5}
                    kicker="Chat and decide"
                    title="Talk it through and decide together"
                    text="Keep trip talk out of a dozen group texts. The trip has its own chat, and quick polls settle the big questions without endless back and forth."
                    points={['One chat per trip, right next to the plan', 'Quick polls for the big decisions', 'Search days, people, stays and expenses in a second']}
                >
                    <div className="mk-mock mk-chat">
                        <div className="mk-msg">
                            <Av c={1}>JL</Av>
                            <span>Beach day or boat trip on Saturday?</span>
                        </div>
                        <div className="mk-poll">
                            <b className="sm">Saturday plan</b>
                            <div className="mk-opt">
                                <span>Boat trip to the caves</span>
                                <span className="mk-votes" style={{ width: '71%' }} />
                                <b>5</b>
                            </div>
                            <div className="mk-opt">
                                <span>Beach day</span>
                                <span className="mk-votes" style={{ width: '29%' }} />
                                <b>2</b>
                            </div>
                        </div>
                        <div className="mk-msg me">
                            <span>Boat trip it is! Booking now 🎉</span>
                        </div>
                    </div>
                </Feature>

                <Feature
                    flip
                    n={6}
                    kicker="Roles and privacy"
                    title="The right access for everyone, kids included"
                    text="Invite everyone with the right role, from the organizer to grandparents who just want to follow along. Sensitive details stay with the people who need them."
                    points={['Trip Admin, Planner, Traveler and read-only Viewer roles', 'Passport numbers and medical notes are encrypted', 'Kids travel linked to a parent or guardian']}
                >
                    <div className="mk-mock">
                        {[
                            ['MA', 0, 'Maya', 'Trip Admin · Treasurer'],
                            ['JL', 1, 'Jordan', 'Planner'],
                            ['SR', 2, 'Sam', 'Traveler'],
                            ['GR', 3, 'Grandma Rose', 'Viewer · reads the plan'],
                        ].map(([k, c, name, role]) => (
                            <div key={String(k)} className="mk-role">
                                <Av c={Number(c)}>{String(k)}</Av>
                                <b className="sm grow">{String(name)}</b>
                                <span className="chip">{String(role)}</span>
                            </div>
                        ))}
                        <div className="mk-lock">
                            <span aria-hidden="true">🔒</span> Passport numbers are encrypted, and Trip Admins never see them
                        </div>
                    </div>
                </Feature>

                <section className="mk-free-band" aria-labelledby="whyfree">
                    <div className="mk-copy">
                        <span className="mk-free">Free, and staying free</span>
                        <h2 id="whyfree">How can Merrymile be free?</h2>
                        <p className="mk-lead">
                            There is no plan to upgrade to and nothing to pay. When you book a hotel or home through Merrymile, the booking site may pay us a small commission, at no extra cost to you.
                            That keeps Merrymile free for everyone in your group. Booking sites get only the place, dates and number of guests, never your name or contact details.
                        </p>
                    </div>
                    <ol className="mk-steps">
                        <li>
                            <b>Create your free account</b>
                            <span className="sm muted">Just an email and a password. Takes a minute.</span>
                        </li>
                        <li>
                            <b>Start a trip</b>
                            <span className="sm muted">Pick dates and places, or explore a sample trip first.</span>
                        </li>
                        <li>
                            <b>Invite your group</b>
                            <span className="sm muted">Everyone joins free, on any phone or computer.</span>
                        </li>
                    </ol>
                </section>

                <section className="mk-final" aria-labelledby="final">
                    <h2 id="final">Your next group trip starts here</h2>
                    <p className="mk-lead">Free for you and everyone you travel with.</p>
                    <Cta big />
                </section>
            </main>
        </MarketingShell>
    );
}
