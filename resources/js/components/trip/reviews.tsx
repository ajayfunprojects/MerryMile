import { useState, type ReactNode } from 'react';
import { fd } from '../../lib/util';
import type { Item, Reviews, Trip } from '../../types';
import { act } from '../ui';

const TONE: Record<Reviews['points'][number]['tone'], string> = { good: 'Loved', mixed: 'Mixed', tip: 'Tip' };
const FIRST = 3;

/**
 * "What travelers say": one quiet link under an AI-suggested activity. Tapping it looks up (or opens)
 * short excerpts from people who have done it, each linked to where it was said. Closed by default
 * so the itinerary stays calm; at most three points show until "more" is tapped.
 */
export function TravelerSays({ t, x, actions }: { t: Trip; x: Item; actions?: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [all, setAll] = useState(false);
    const r = x.reviews;
    const shows = x.origin === 'ai' && (!!r || !!t.can.reviews);
    if (!shows) return actions ? <div className="row tsays-row">{actions}</div> : null;
    if (r && !r.points.length)
        return (
            <div className="row tsays-row">
                {actions}
                <span className="xs muted">No traveler reviews found yet</span>
            </div>
        );

    const toggle = () => {
        if (r) return setOpen(!open);
        setBusy(true);
        act('post', `/activities/${x.id}/reviews`, {}, { onSuccess: () => setOpen(true), onFinish: () => setBusy(false) });
    };
    const shown = r ? (all ? r.points : r.points.slice(0, FIRST)) : [];
    const panel = 'says-' + x.id;

    return (
        <div className="tsays-wrap">
            <div className="row tsays-row">
                {actions}
                <button type="button" className="tsays-btn" onClick={toggle} disabled={busy} aria-expanded={!!r && open} aria-controls={r ? panel : undefined}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                    </svg>
                    {busy ? 'Reading traveler reviews…' : 'What travelers say'}
                    {r && !busy && <span className={'tsays-chev' + (open ? ' up' : '')} aria-hidden="true" />}
                </button>
            </div>
            {r && open && (
                <div className="tsays" id={panel}>
                    {r.summary && <p className="tsays-sum">{r.summary}</p>}
                    <ul>
                        {shown.map((p, i) => (
                            <li key={i} className={'tsays-pt ' + p.tone}>
                                <div>
                                    <span className="tsays-tone">{TONE[p.tone]}</span> {p.text}
                                </div>
                                {p.quotes.map((q, j) => (
                                    <blockquote key={j}>
                                        “{q.text}”
                                        {q.url ? (
                                            <a href={q.url} target="_blank" rel="noopener noreferrer nofollow ugc">
                                                {q.source} ↗
                                            </a>
                                        ) : (
                                            <span className="muted"> · {q.source}</span>
                                        )}
                                    </blockquote>
                                ))}
                            </li>
                        ))}
                    </ul>
                    {r.points.length > FIRST && (
                        <button type="button" className="linkbtn xs" onClick={() => setAll(!all)}>
                            {all ? 'Show less' : `Show ${r.points.length - FIRST} more`}
                        </button>
                    )}
                    <p className="xs muted">
                        {r.sample
                            ? 'Sample reviews. Real ones appear once the AI is connected.'
                            : `Short excerpts from public reviews, found by AI web search. Checked ${fd(r.checked, { month: 'short', day: 'numeric' })}.`}
                    </p>
                </div>
            )}
        </div>
    );
}
