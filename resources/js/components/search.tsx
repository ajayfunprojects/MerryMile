import { router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fd } from '../lib/util';
import type { Trip } from '../types';
import { usd } from './trip/expenses';
import { Go, live, scrollToDay } from './trip/shared';
import { Modal } from './ui';

type Hit = { kind: string; title: string; sub: string; trip: Trip; tab: string; view?: string; day?: number; text: string };

/**
 * Search across the trips the user can see: trips, days, activities, stays, people and expenses.
 * It searches only what the server already sent for this user, so it never reveals anything new.
 */
function entries(trips: Trip[]): Hit[] {
    const out: Hit[] = [];
    const add = (h: Omit<Hit, 'text'>, ...extra: (string | null | undefined)[]) => out.push({ ...h, text: [h.title, h.sub, ...extra].join(' ').toLowerCase() });
    trips.forEach((t) => {
        add({ kind: 'Trip', title: t.name, sub: `${fd(t.start, { month: 'short', day: 'numeric' })} to ${fd(t.end, { month: 'short', day: 'numeric', year: 'numeric' })}`, trip: t, tab: 'overview' }, t.dests.join(' '));
        t.days.forEach((d) => {
            if (d.title) add({ kind: 'Day', title: `Day ${d.n} · ${d.title}`, sub: `${fd(d.date)} · ${t.name}`, trip: t, tab: 'plan', view: 'days', day: d.n }, d.stay);
            live(d).forEach((x) => add({ kind: 'Activity', title: x.text, sub: `Day ${d.n}, ${fd(d.date, { month: 'short', day: 'numeric' })} · ${t.name}`, trip: t, tab: 'plan', view: 'days', day: d.n }, x.status, x.interest));
        });
        t.stays.forEach((s) => add({ kind: 'Stay', title: s.name, sub: `${s.city} · ${fd(s.from, { month: 'short', day: 'numeric' })} to ${fd(s.to, { month: 'short', day: 'numeric' })} · ${t.name}`, trip: t, tab: 'plan', view: 'stays' }));
        t.travelers.forEach((p) => add({ kind: 'Person', title: p.name, sub: (p.isSelf ? 'You · ' : '') + t.name, trip: t, tab: 'people' }));
        t.money?.expenses.forEach((e) => add({ kind: 'Expense', title: `${e.title} · ${usd(e.amount)}`, sub: `${e.paidByName} paid · ${fd(e.date, { month: 'short', day: 'numeric' })} · ${t.name}`, trip: t, tab: 'money', view: 'expenses' }, e.note, e.category));
    });
    return out;
}

const ORDER = ['Trip', 'Day', 'Activity', 'Stay', 'Person', 'Expense'];

export function SearchDialog({ trips, here, onClose }: { trips: Trip[]; here?: { id: number; go: Go }; onClose: () => void }) {
    const all = useMemo(() => entries(trips), [trips]);
    const [q, setQ] = useState('');
    const [sel, setSel] = useState(0);
    const list = useRef<HTMLDivElement>(null);
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = words.length
        ? all
              .filter((h) => words.every((w) => h.text.includes(w)))
              .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
              .slice(0, 40)
        : [];
    useEffect(() => {
        setSel(0);
    }, [q]);
    useEffect(() => {
        list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    }, [sel]);

    const open = (h: Hit) => {
        onClose();
        if (here && here.id === h.trip.id) {
            here.go(h.tab, h.view);
            if (h.day) scrollToDay(h.day);
            return;
        }
        const qs = `tab=${h.tab}${h.view ? '&view=' + h.view : ''}${h.day ? '#day-' + h.day : ''}`;
        router.visit(`/trips/${h.trip.id}?${qs}`);
    };

    return (
        <Modal label="Search" onClose={onClose}>
            <div className="stack searchbox">
                <div className="searchfield">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <circle cx="11" cy="11" r="7" />
                        <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <input
                        autoFocus
                        type="search"
                        role="combobox"
                        aria-expanded={hits.length > 0}
                        aria-controls="search-results"
                        aria-activedescendant={hits[sel] ? 'sr-' + sel : undefined}
                        aria-label={here ? 'Search this trip' : 'Search your trips'}
                        placeholder={here ? 'Search days, activities, stays, people, expenses' : 'Search trips, activities, stays, people, expenses'}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') (e.preventDefault(), setSel(Math.min(sel + 1, hits.length - 1)));
                            if (e.key === 'ArrowUp') (e.preventDefault(), setSel(Math.max(sel - 1, 0)));
                            if (e.key === 'Enter' && hits[sel]) (e.preventDefault(), open(hits[sel]));
                        }}
                    />
                </div>
                <div id="search-results" role="listbox" aria-label="Results" className="searchlist" ref={list}>
                    {hits.map((h, i) => (
                        <div key={i} id={'sr-' + i} role="option" aria-selected={i === sel} className="searchhit" onMouseEnter={() => setSel(i)} onClick={() => open(h)}>
                            <span className="chip" style={{ fontSize: 12, padding: '2px 10px', minHeight: 0 }}>
                                {h.kind}
                            </span>
                            <div className="grow" style={{ minWidth: 0 }}>
                                <b className="sm">{h.title}</b>
                                <div className="xs muted">{h.sub}</div>
                            </div>
                        </div>
                    ))}
                    {words.length > 0 && !hits.length && <p className="sm muted">Nothing matches “{q}”.</p>}
                    {!words.length && <p className="sm muted">Type a place, an activity, a hotel, a person or an expense. Tip: press / to search from anywhere.</p>}
                </div>
            </div>
        </Modal>
    );
}

/** The magnifier button. Also opens with "/" or Ctrl/⌘+K when you're not typing in a field. */
export function SearchButton({ trips, here }: { trips: Trip[]; here?: { id: number; go: Go } }) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            const typing = (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]');
            if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
                e.preventDefault();
                setOpen(true);
            }
        };
        document.addEventListener('keydown', key);
        return () => document.removeEventListener('keydown', key);
    }, []);
    return (
        <>
            <button type="button" className="btn ghost sm icon" aria-label="Search (press /)" title="Search (press /)" onClick={() => setOpen(true)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                </svg>
            </button>
            {open && <SearchDialog trips={trips} here={here} onClose={() => setOpen(false)} />}
        </>
    );
}
