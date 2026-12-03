import { Head, router } from '@inertiajs/react';
import { Fragment, ReactElement, useEffect, useState } from 'react';
import { Shell } from '../../components/layout';
import { ActivitiesTab } from '../../components/trip/activities';
import { AddMenu } from '../../components/trip/add-menu';
import { ChatTab } from '../../components/trip/chat';
import { ExpensesTab } from '../../components/trip/expenses';
import { TripHeader, TripNavBar } from '../../components/trip/header';
import { ItineraryTab } from '../../components/trip/itinerary';
import { OverviewTab } from '../../components/trip/overview';
import { Go, resolveTab, scrollToDay, Section, VIEWS } from '../../components/trip/shared';
import { StaysTab } from '../../components/trip/stays';
import { SubBarSlot } from '../../components/trip/subbar';
import { TravelTab } from '../../components/trip/travel';
import { SettingsTab } from '../../components/trip/settings';
import { TravelersTab } from '../../components/trip/travelers';
import type { Trip } from '../../types';

export default function ShowTrip({ trip, tab: initialTab }: { trip: Trip; tab: string }) {
    const [at, setAt] = useState(() => resolveTab(trip, initialTab, new URLSearchParams(window.location.search).get('view')));

    /** Open a section (and sub-view). Old tab names work too. `extra` adds e.g. ?filter=todo or ?add=expense. */
    const go: Go = (tab, view, extra = {}) => {
        const next = resolveTab(trip, tab, view);
        setAt(next);
        const url = new URL(window.location.href);
        url.search = '';
        url.searchParams.set('tab', next.section);
        if (next.view) url.searchParams.set('view', next.view);
        Object.entries(extra).forEach(([k, v]) => url.searchParams.set(k, v));
        url.hash = '';
        window.history.replaceState(window.history.state, '', url.toString());
        window.scrollTo({ top: 0 });
    };

    // Deep links such as /trips/1?tab=plan#day-4
    useEffect(() => {
        const m = window.location.hash.match(/^#day-(\d+)$/);
        if (m) scrollToDay(+m[1]);
    }, []);

    // Keep the chat fresh while it is open.
    useEffect(() => {
        if (at.section !== 'chat') return;
        const t = window.setInterval(() => {
            if (document.visibilityState === 'visible') router.reload({ only: ['trip'] });
        }, 5000);
        return () => window.clearInterval(t);
    }, [at.section]);

    const views: Record<Section, Record<string, ReactElement | null>> = {
        overview: { '': <OverviewTab trip={trip} go={go} /> },
        plan: { days: <ItineraryTab trip={trip} />, activities: <ActivitiesTab trip={trip} go={go} />, stays: <StaysTab trip={trip} />, flights: <TravelTab trip={trip} /> },
        money: { expenses: trip.money ? <ExpensesTab trip={trip} view="expenses" go={go} /> : null, settle: trip.money ? <ExpensesTab trip={trip} view="settle" go={go} /> : null },
        chat: { '': <ChatTab trip={trip} goTab={(k) => go(k)} /> },
        people: { '': <TravelersTab trip={trip} /> },
        settings: { '': <SettingsTab trip={trip} /> },
    };
    const sub = VIEWS[at.section];
    const [slot, setSlot] = useState<HTMLElement | null>(null);

    return (
        <Shell active="trips" tripNav={<TripNavBar trip={trip} section={at.section} go={go} />}>
            <Head title={trip.name} />
            <main className="stack">
                <TripHeader trip={trip} section={at.section} go={go} />
                {sub && (
                    <div className="subrow">
                        <nav className="subtabs" aria-label={at.section === 'plan' ? 'Plan views' : 'Money views'}>
                            {sub.map(([k, l]) => (
                                <button key={k} type="button" aria-pressed={at.view === k} onClick={() => go(at.section, k)}>
                                    {l}
                                    {badge(trip, at.section, k) > 0 && <span className="subbadge">{badge(trip, at.section, k)}</span>}
                                </button>
                            ))}
                        </nav>
                        <div className="subextra" ref={setSlot}></div>
                    </div>
                )}
                <SubBarSlot.Provider value={sub ? slot : null}>
                    <Fragment key={at.section + ':' + at.view}>{views[at.section][at.view]}</Fragment>
                </SubBarSlot.Provider>
                <AddMenu trip={trip} go={go} />
            </main>
        </Shell>
    );
}

/** Small counts on sub-tabs: stays not booked, travelers without an arrival flight, payments still open. */
function badge(t: Trip, section: Section, view: string): number {
    if (section === 'plan' && view === 'stays') return t.stays.filter((s) => s.status !== 'booked').length;
    if (section === 'plan' && view === 'flights') return t.can.personal ? t.travelers.filter((p) => !p.isMinor && !p.flights?.arr).length : 0;
    if (section === 'money' && view === 'settle' && t.money) {
        const byFamily = t.money.settleBy === 'family' && t.money.families.some((f) => f.adults.length);
        return byFamily ? t.money.familyTransfers.length : t.money.transfers.length;
    }
    return 0;
}
