import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import type { Trip } from '../../types';

/**
 * Where a traveler's name links to: their profile. Only for people the server lets see profiles
 * (anyone on the trip except Viewers, TravelerAccess::canView), and only for travelers on this trip.
 */
export function personHref(t: Trip, id?: number | string | null): string | null {
    const n = typeof id === 'string' ? Number(id.replace(/^t/, '')) : id;
    if (!n || !t.can.personal || !t.travelers.some((p) => p.id === n)) return null;
    return '/travelers/' + n;
}

/** A traveler's name that opens their profile. `id` is a traveler id or a "t123" key. Plain text when there is nowhere to go. */
export function Who({ t, id, children, className }: { t: Trip; id?: number | string | null; children: ReactNode; className?: string }) {
    const href = personHref(t, id);
    if (!href) return className ? <span className={className}>{children}</span> : <>{children}</>;
    return (
        <Link className={'who-link' + (className ? ' ' + className : '')} href={href}>
            {children}
        </Link>
    );
}
