import { todayIso } from '../../lib/util';
import type { Day, Trip } from '../../types';

export const live = (d: Day) => d.items.filter((x) => x.status !== 'dismissed');

export function scrollToDay(n: number) {
    setTimeout(() => {
        const x = document.getElementById('day-' + n);
        if (x) x.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
}

/** Trip interests and every traveler's picks count equally. */
export function groupInterests(t: Trip): [string, { trip: number; who: string[] }][] {
    const m: Record<string, { trip: number; who: string[] }> = {};
    t.interests.forEach((i) => (m[i] = { trip: 1, who: [] }));
    t.travelers.forEach((p) => (p.interests || []).forEach((i) => (m[i] = m[i] || { trip: 0, who: [] }).who.push(p.first)));
    return Object.entries(m).sort((a, b) => b[1].trip + b[1].who.length - (a[1].trip + a[1].who.length));
}

export const covered = (t: Trip, i: string) => t.days.some((d) => d.items.some((x) => x.interest === i && x.status !== 'dismissed'));

/** The trip's sections. Plan and Money have sub-views; Viewers have no Money. */
/** 'settings' is not in the section bar: it opens from the trip's ⋯ menu. */
export type Section = 'overview' | 'plan' | 'money' | 'chat' | 'people' | 'settings';
export const SECTIONS: [Section, string][] = [
    ['overview', 'Overview'],
    ['plan', 'Plan'],
    ['money', 'Money'],
    ['chat', 'Chat'],
    ['people', 'People'],
];
export const VIEWS: Partial<Record<Section, [string, string][]>> = {
    plan: [
        ['days', 'Days'],
        ['activities', 'Activities'],
        ['stays', 'Stays'],
        ['flights', 'Flights'],
    ],
    money: [
        ['expenses', 'Expenses'],
        ['settle', 'Settle up'],
    ],
};

/** Opens a section (and sub-view); `extra` adds query values such as filter=todo or add=expense. */
export type Go = (tab: string, view?: string, extra?: Record<string, string>) => void;

export const tripSections = (t: Trip) => SECTIONS.filter(([k]) => k !== 'money' || !!t.money);

/**
 * Where a link lands. Old tab names keep working (bookmarks, emails, the dashboard):
 * itinerary → Plan › Days, travel → Plan › Flights, stays → Plan › Stays, expenses → Money,
 * travelers and visas → People, today → Overview.
 */
export function resolveTab(t: Trip, tab?: string | null, view?: string | null): { section: Section; view: string } {
    const legacy: Record<string, [Section, string]> = {
        itinerary: ['plan', 'days'],
        travel: ['plan', 'flights'],
        stays: ['plan', 'stays'],
        expenses: ['money', 'expenses'],
        settle: ['money', 'settle'],
        travelers: ['people', ''],
        visas: ['people', ''],
        today: ['overview', ''],
    };
    const [asked, legacyView] = legacy[tab ?? ''] ?? [(tab || 'overview') as Section, ''];
    const section = asked === 'settings' || tripSections(t).some(([k]) => k === asked) ? asked : 'overview';
    const views = VIEWS[section];
    const want = view || legacyView;
    return { section, view: views ? (views.some(([k]) => k === want) ? want : views[0][0]) : '' };
}

/** Before, during or after the trip (or archived). The Overview changes with it. */
export type Stage = 'planning' | 'during' | 'ended' | 'archived';
export function tripStage(t: Trip): Stage {
    if (t.archived) return 'archived';
    const today = todayIso();
    return today < t.start ? 'planning' : today <= t.end ? 'during' : 'ended';
}

/** Is the trip happening today? */
export const duringTrip = (t: Trip) => tripStage(t) === 'during';

/** "India: Assam", "India: Meghalaya" → "Assam and Meghalaya, India". Countries without a region stay as they are. */
export function placesLabel(dests: string[]) {
    const byCountry = new Map<string, string[]>();
    for (const d of dests) {
        const i = d.indexOf(': ');
        const [country, region] = i > 0 ? [d.slice(0, i), d.slice(i + 2)] : [d, ''];
        if (!byCountry.has(country)) byCountry.set(country, []);
        if (region) byCountry.get(country)!.push(region);
    }
    const and = (l: string[]) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
    return [...byCountry].map(([c, r]) => (r.length ? and(r) + ', ' + c : c)).join(' · ');
}
