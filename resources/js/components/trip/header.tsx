import { Link, router } from '@inertiajs/react';
import { ReactElement, useState } from 'react';
import { ADDON_LABEL, D, fd, ROLE_LABEL, todayIso } from '../../lib/util';
import type { Trip } from '../../types';
import { act, Avs, Chip, Field, MenuItem, Modal, MoreMenu, ToggleChip } from '../ui';
import { SearchButton } from '../search';
import { Go, placesLabel, Section, tripSections, tripStage } from './shared';

export function InviteModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
    const [f, setF] = useState({ email: '', role: 'adult_traveler', addons: [] as string[] });
    const [busy, setBusy] = useState(false);
    return (
        <Modal label="Invite" onClose={onClose}>
            <div className="row between">
                <h2>Invite to {trip.name}</h2>
                <button className="btn ghost sm" onClick={onClose}>
                    Close
                </button>
            </div>
            <Field id="iv-em" label="Email">
                <input id="iv-em" type="email" value={f.email} placeholder="name@email.com" onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Field>
            <div>
                <div className="xs muted" style={{ marginBottom: 6 }}>
                    Role
                </div>
                <div className="wrap">
                    {['planner', 'adult_traveler', 'viewer'].map((r) => (
                        <ToggleChip key={r} on={f.role === r} onClick={() => setF({ ...f, role: r })}>
                            {ROLE_LABEL[r]}
                        </ToggleChip>
                    ))}
                </div>
                <p className="xs muted" style={{ marginTop: 6 }}>
                    {
                        {
                            planner: 'Edits the itinerary and accepts suggestions.',
                            adult_traveler: 'Chats, votes, and edits their own profile and flights.',
                            viewer: 'Reads the itinerary only, with no personal details. Good for grandparents or a driver.',
                        }[f.role]
                    }
                </p>
            </div>
            <div>
                <div className="xs muted" style={{ marginBottom: 6 }}>
                    Add-ons
                </div>
                <div className="wrap">
                    {['treasurer', 'guardian'].map((a) => (
                        <ToggleChip key={a} on={f.addons.includes(a)} onClick={() => setF({ ...f, addons: f.addons.includes(a) ? f.addons.filter((x) => x !== a) : [...f.addons, a] })}>
                            {ADDON_LABEL[a]}
                        </ToggleChip>
                    ))}
                </div>
            </div>
            <button
                className="btn"
                disabled={busy}
                onClick={() => {
                    setBusy(true);
                    act('post', `/trips/${trip.id}/invites`, f, { onSuccess: onClose, onFinish: () => setBusy(false) });
                }}
            >
                Send invite
            </button>
            <p className="xs muted">The invite email holds a link that expires in 7 days. You can also copy the link from the Travelers tab and send it yourself.</p>
        </Modal>
    );
}

export function DeleteModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
    const [name, setName] = useState('');
    return (
        <Modal label="Delete trip" onClose={onClose}>
            <h2>Delete {trip.name}?</h2>
            <p className="muted sm">This removes the itinerary, stays, chat and everything else for everyone on the trip. It cannot be undone. Archiving keeps a read-only copy instead.</p>
            <Field id="del-name" label="Type the trip name to confirm">
                <input id="del-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="row">
                <button className="btn danger" disabled={name !== trip.name} onClick={() => router.delete(`/trips/${trip.id}`, { data: { confirm: name } })}>
                    Delete forever
                </button>
                <button className="btn ghost" onClick={onClose}>
                    Cancel
                </button>
            </div>
        </Modal>
    );
}

/** "Planning · starts in 12 days", "Day 3 of 11", "Ended Dec 25" or "Archived". */
export function stageLabel(t: Trip): [string, string] {
    const stage = tripStage(t);
    const days = (a: string, b: string) => Math.round((D(b).getTime() - D(a).getTime()) / 864e5);
    if (stage === 'archived') return ['Archived', 'dash'];
    if (stage === 'ended') return ['Ended ' + fd(t.end, { month: 'short', day: 'numeric' }), 'dash'];
    if (stage === 'during') return [`Day ${days(t.start, todayIso()) + 1} of ${days(t.start, t.end) + 1}`, 'ok'];
    const n = days(todayIso(), t.start);
    return ['Planning · ' + (n === 1 ? 'starts tomorrow' : `starts in ${n} days`), 'on'];
}

const SECTION_ICONS: Record<Section, ReactElement> = {
    overview: <path d="M3 11l9-7 9 7v9H3z M9 20v-6h6v6" />,
    plan: <path d="M4 5h16v15H4z M4 10h16 M9 3v4 M15 3v4" />,
    money: <path d="M3 6h18v12H3z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5" />,
    chat: <path d="M4 5h16v11H9l-5 4z" />,
    settings: <path d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6" />,
    people: <path d="M9 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7 M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5 M17 6.5a2.5 2.5 0 1 0 0 5 M19 20c-.3-1.8-1-3.2-2-4.2" />,
};

/** On phones, the trip's sections take over the bottom bar (the app's own Trips, People and You are one tap away via ‹ Trips). */
export function TripNavBar({ trip: t, section, go }: { trip: Trip; section: Section; go: Go }) {
    return (
        <nav className="tripnav" aria-label="Trip sections">
            {tripSections(t).map(([k, l]) => (
                <button key={k} type="button" className="nav" aria-current={section === k ? 'page' : undefined} onClick={() => go(k)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {SECTION_ICONS[k]}
                    </svg>
                    {l}
                </button>
            ))}
        </nav>
    );
}

export function TripHeader({ trip: t, section, go }: { trip: Trip; section: Section; go: Go }) {
    const [modal, setModal] = useState<null | 'invite'>(null);
    const people = t.travelers.map((p) => ({ key: p.key, name: p.name }));
    // Less-used and risky actions live in the ⋯ menu to keep the header calm.
    const [stage, stageCls] = stageLabel(t);
    const more: MenuItem[] = [
        ...(t.can.admin ? [{ label: 'Invite people', onSelect: () => setModal('invite') }] : []),
        { label: 'Trip settings', onSelect: () => go('settings') },
    ];
    return (
        <div className="stack">
            <div className="hero tripbar">
                <div className="row between">
                    <div style={{ minWidth: 0 }}>
                        <Link className="backlink" href="/trips">
                            ‹ All trips
                        </Link>
                        <h1>{t.name}</h1>
                        <p className="muted tripdates">
                            {fd(t.start, { month: 'short', day: 'numeric' })} to {fd(t.end, { month: 'short', day: 'numeric', year: 'numeric' })} · {placesLabel(t.dests)}
                        </p>
                    </div>
                    <div className="row tb-right">
                        <div className="row tb-meta">
                            <button type="button" className="avbtn" onClick={() => go('people')} aria-label={`${people.length} travelers: open People`}>
                                <Avs people={people} />
                            </button>
                            <Chip cls={stageCls}>{stage}</Chip>
                        </div>
                        <div className="row tb-actions">
                            <MoreMenu
                                label="Share or export"
                                trigger="Share"
                                items={[
                                    { label: 'Export PDF', onSelect: () => window.open(`/trips/${t.id}/print`, '_blank', 'noopener') },
                                    ...(t.money ? [{ label: 'Settle-up summary', onSelect: () => window.open(`/trips/${t.id}/settle-up`, '_blank', 'noopener') }] : []),
                                    { label: 'Add to calendar (.ics)', onSelect: () => (window.location.href = `/trips/${t.id}/calendar.ics`) },
                                ]}
                            />
                            <SearchButton trips={[t]} here={{ id: t.id, go }} />
                            <MoreMenu label="More trip actions" items={more} />
                        </div>
                    </div>
                </div>
                <nav className="ttabs" aria-label="Trip sections">
                    {tripSections(t).map(([k, l]) => (
                        <button key={k} type="button" aria-current={section === k ? 'page' : undefined} onClick={() => go(k)}>
                            {l}
                        </button>
                    ))}
                </nav>
            </div>
            {t.archived && <div className="warnbox">This trip is archived and read-only. {t.can.adminRole ? 'Reopen it to make changes.' : ''}</div>}
            {modal === 'invite' && <InviteModal trip={t} onClose={() => setModal(null)} />}
        </div>
    );
}
