import { createContext, ReactNode, useContext } from 'react';
import { createPortal } from 'react-dom';

/** The row under the trip header that holds a section's sub-tabs. Views can put their filter pills on it too. */
export const SubBarSlot = createContext<HTMLElement | null>(null);

/** Renders its children on the sub-tab row when there is one, otherwise right where it is. */
export function OnSubBar({ children }: { children: ReactNode }) {
    const el = useContext(SubBarSlot);
    return el ? createPortal(children, el) : <>{children}</>;
}
