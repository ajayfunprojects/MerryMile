import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { Logo } from './ui';

/** Header and footer for the public pages: home, privacy and terms. */
export function MarketingShell({ children }: { children: ReactNode }) {
    return (
        <div className="mk">
            <header className="mk-top">
                <Link href="/" className="logo" aria-label="Merrymile home">
                    <Logo />
                    <span>
                        Merry<b>mile</b>
                    </span>
                </Link>
                <nav className="mk-topnav" aria-label="Account">
                    <Link href="/login" className="mk-signin">
                        Sign in
                    </Link>
                    <Link href="/register" className="btn coral sm">
                        Sign up free
                    </Link>
                </nav>
            </header>
            {children}
            <footer className="mk-foot">
                <span className="logo">
                    <Logo />
                    <span>
                        Merry<b>mile</b>
                    </span>
                </span>
                <span className="xs muted">Travel Together, Fun Together, Memories for a Lifetime</span>
                <nav className="row sm" aria-label="Footer">
                    <Link href="/register">Create a free account</Link>
                    <Link href="/login">Sign in</Link>
                    <Link href="/privacy">Privacy</Link>
                    <Link href="/terms">Terms</Link>
                </nav>
                <span className="xs muted">© {new Date().getFullYear()} Merrymile</span>
            </footer>
        </div>
    );
}

/** Something only the owner can fill in (company name, address…). Shown highlighted until replaced. */
export function Fill({ children }: { children: ReactNode }) {
    return <mark className="fill">[{children}]</mark>;
}
