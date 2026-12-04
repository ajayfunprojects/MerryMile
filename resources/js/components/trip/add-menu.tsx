import { useEffect, useRef, useState } from 'react';
import { fd, todayIso } from '../../lib/util';
import type { Trip } from '../../types';
import { act, Field, Modal } from '../ui';
import { Go } from './shared';

/**
 * The one "+ Add" button on every trip screen: the few things people add most, wherever they are.
 * Each choice shows only for people allowed to do it.
 */
export function AddMenu({ trip: t, go }: { trip: Trip; go: Go }) {
    const [open, setOpen] = useState(false);
    const [activity, setActivity] = useState(false);
    const wrap = useRef<HTMLDivElement>(null);
    const me = t.travelers.find((p) => p.isSelf);

    useEffect(() => {
        if (!open) return;
        wrap.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus();
        const away = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);

    const items = [
        t.money && t.can.addExpense && { label: 'Add an expense', sub: 'Split it with the group', run: () => go('money', 'expenses', { add: 'expense' }) },
        t.can.edit && t.days.length > 0 && { label: 'Add an activity', sub: 'To any day of the trip', run: () => setActivity(true) },
        t.can.chat && { label: 'Message the group', sub: 'Open the chat', run: () => go('chat') },
        me?.canEditFlights && { label: me.flights?.arr ? 'Change your flight' : 'Add your flight', sub: 'Number and date; times fill in', run: () => go('plan', 'flights') },
    ].filter(Boolean) as { label: string; sub: string; run: () => void }[];
    if (!items.length) return null;

    return (
        <div className="addmenu" ref={wrap}>
            {open && (
                <div className="addlist" role="menu" aria-label="Add">
                    {items.map((it) => (
                        <button
                            key={it.label}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setOpen(false);
                                it.run();
                            }}
                        >
                            <b>{it.label}</b>
                            <span className="xs muted">{it.sub}</span>
                        </button>
                    ))}
                </div>
            )}
            <button type="button" className="fab" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true" style={{ transform: open ? 'rotate(45deg)' : undefined }}>
                    <path d="M12 5v14M5 12h14" />
                </svg>
                {open ? 'Close' : 'Add'}
            </button>
            {activity && <AddActivity trip={t} onClose={() => setActivity(false)} />}
        </div>
    );
}

/** Pick a day (today during the trip, else the first day) and type the activity. */
function AddActivity({ trip: t, onClose }: { trip: Trip; onClose: () => void }) {
    const today = t.days.find((d) => d.date === todayIso());
    const [day, setDay] = useState(String((today ?? t.days[0]).id));
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    return (
        <Modal label="Add an activity" onClose={onClose}>
            <h2>Add an activity</h2>
            <form
                className="stack"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!text.trim()) return;
                    setBusy(true);
                    act('post', `/days/${day}/activities`, { text: text.trim() }, { onSuccess: onClose, onFinish: () => setBusy(false) });
                }}
            >
                <Field id="aa-day" label="Day">
                    <select id="aa-day" value={day} onChange={(e) => setDay(e.target.value)}>
                        {t.days.map((d) => (
                            <option key={d.id} value={d.id}>
                                Day {d.n} · {fd(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}
                                {d.title ? ' · ' + d.title : ''}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field id="aa-text" label="Activity">
                    <input id="aa-text" value={text} placeholder="e.g. Sunset at Umiam Lake" onChange={(e) => setText(e.target.value)} autoFocus />
                </Field>
                <div className="row">
                    <button className="btn" disabled={busy || !text.trim()}>
                        Add
                    </button>
                    <button type="button" className="btn ghost" onClick={onClose}>
                        Cancel
                    </button>
                </div>
            </form>
        </Modal>
    );
}
