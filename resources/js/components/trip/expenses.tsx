import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import { copy, fd, todayIso } from '../../lib/util';
import type { Money, PayOption, SharedProps, Trip } from '../../types';
import { act, Field, MoreMenu, useToast } from '../ui';
import { ExpenseImport } from './expense-import';
import { Who } from './person';
import { Go } from './shared';
import { OnSubBar } from './subbar';

type Expense = Money['expenses'][number];

/** Expense categories: key, label, and the short tag shown on each row. Same list as Expense::CATEGORIES. */
export const CATS: [Expense['category'], string, string][] = [
    ['flights', 'Flights', 'FL'],
    ['stay', 'Stay', 'ST'],
    ['food', 'Food & drinks', 'FD'],
    ['transport', 'Local transport', 'TR'],
    ['activities', 'Activities & tickets', 'AC'],
    ['shopping', 'Shopping', 'SH'],
    ['fees', 'Fees & visas', 'FE'],
    ['tips', 'Tips', 'TP'],
    ['other', 'Other', 'OT'],
];

/** Cents → "$1,234.50". */
export const usd = (c: number) => (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toCents = (v: string) => Math.round((parseFloat(v) || 0) * 100);

/** Equal split in cents; leftover cents go to the first people (same rule as the server). */
function splitEqually(cents: number, n: number) {
    const base = Math.floor(cents / n);
    return Array.from({ length: n }, (_, i) => base + (i < cents - base * n ? 1 : 0));
}

function ExpenseForm({ t, m, edit, onClose }: { t: Trip; m: Money; edit?: Expense; onClose: () => void }) {
    const { errors } = usePage<SharedProps>().props;
    const today = todayIso();
    const defaultDate = today < t.start ? t.start : today > t.end ? t.end : today;
    const everyone = t.travelers.map((p) => p.id);
    const [f, setF] = useState({
        title: edit?.title ?? '',
        amount: edit ? (edit.amount / 100).toFixed(2) : '',
        category: (edit?.category ?? '') as Expense['category'] | '', // must be picked: no silent default
        note: edit?.note ?? '',
        spent_on: edit?.date ?? defaultDate,
        paid_by: edit?.paidBy ?? m.me ?? m.adults[0]?.id ?? 0,
        split_type: edit?.split ?? ('equal' as 'equal' | 'exact'),
        travelers: edit ? edit.shares.map((s) => s.id) : everyone,
        shares: Object.fromEntries((edit?.shares ?? []).map((s) => [s.id, (s.amount / 100).toFixed(2)])) as Record<number, string>,
    });
    const [busy, setBusy] = useState(false);
    const cents = toCents(f.amount);
    const picked = t.travelers.filter((p) => f.travelers.includes(p.id));
    const equal = splitEqually(cents, Math.max(1, picked.length));
    const exactSum = picked.reduce((n, p) => n + toCents(f.shares[p.id] || ''), 0);
    const toggle = (id: number) => setF({ ...f, travelers: f.travelers.includes(id) ? f.travelers.filter((x) => x !== id) : [...f.travelers, id] });
    const err = (k: string) => (errors as Record<string, string> | undefined)?.[k];

    const missing = [!f.title.trim() && 'an item', !f.category && 'a category', cents <= 0 && 'an amount'].filter((x): x is string => !!x);
    const save = () => {
        setBusy(true);
        const body = { ...f, travelers: picked.map((p) => p.id), shares: f.split_type === 'exact' ? f.shares : undefined };
        act(edit ? 'put' : 'post', edit ? `/expenses/${edit.id}` : `/trips/${t.id}/expenses`, body, { onSuccess: onClose, onFinish: () => setBusy(false) });
    };

    return (
        <div className="card stack">
            <h3>{edit ? 'Edit expense' : 'Add an expense'}</h3>
            <div className="g2">
                <Field id="ex-title" label="Item: what was it for?" error={err('title')}>
                    <input id="ex-title" value={f.title} placeholder="e.g. Dinner at the river cafe" onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus />
                </Field>
                <Field id="ex-amount" label="Amount, USD" error={err('amount')}>
                    <input id="ex-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={f.amount} placeholder="0.00" onChange={(e) => setF({ ...f, amount: e.target.value })} />
                </Field>
                {m.canSettle ? (
                    <Field id="ex-paid" label="Paid by" error={err('paid_by')}>
                        <select id="ex-paid" value={f.paid_by} onChange={(e) => setF({ ...f, paid_by: Number(e.target.value) })}>
                            {m.adults.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name}
                                    {a.id === m.me ? ' (you)' : ''}
                                </option>
                            ))}
                        </select>
                    </Field>
                ) : (
                    <div className="fld">
                        <label>Paid by</label>
                        <div className="sm" style={{ padding: '12px 0' }}>
                            You
                        </div>
                        {err('paid_by') && <div className="err">{err('paid_by')}</div>}
                    </div>
                )}
                <Field id="ex-date" label="Date" error={err('spent_on')}>
                    <input id="ex-date" type="date" value={f.spent_on} onChange={(e) => setF({ ...f, spent_on: e.target.value })} />
                </Field>
            </div>
            <div className="fld">
                <label>Category</label>
                <div className="wrap" role="group" aria-label="Category">
                    {CATS.map(([k, l]) => (
                        <button key={k} type="button" className="chip" aria-pressed={f.category === k} onClick={() => setF({ ...f, category: k })}>
                            {l}
                        </button>
                    ))}
                </div>
                {err('category') && <div className="err">{err('category')}</div>}
            </div>
            <Field id="ex-note" label="Notes (optional)" error={err('note')}>
                <textarea id="ex-note" rows={2} maxLength={500} value={f.note} placeholder="e.g. Paid in cash at check-in; includes breakfast" onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
            <div className="fld">
                <div className="row between">
                    <label>Who does it cover?</label>
                    <div className="seg" role="group" aria-label="How to split">
                        <button type="button" aria-pressed={f.split_type === 'equal'} onClick={() => setF({ ...f, split_type: 'equal' })}>
                            Split equally
                        </button>
                        <button type="button" aria-pressed={f.split_type === 'exact'} onClick={() => setF({ ...f, split_type: 'exact' })}>
                            Exact amounts
                        </button>
                    </div>
                </div>
                <div className="stack" style={{ gap: 6 }}>
                    {t.travelers.map((p) => {
                        const on = f.travelers.includes(p.id);
                        const idx = picked.findIndex((x) => x.id === p.id);
                        return (
                            <label key={p.id} className="pick splitrow">
                                <input type="checkbox" checked={on} onChange={() => toggle(p.id)} />
                                <span className="grow">
                                    {p.first}
                                    {p.isMinor && (
                                        <span className="xs muted">
                                            {' '}
                                            · child, billed to {m.billing.find((b) => b.id === p.id) ? m.adults.find((a) => a.id === m.billing.find((b) => b.id === p.id)!.adult)?.name.split(' ')[0] : 'their adult'}
                                        </span>
                                    )}
                                </span>
                                {on &&
                                    (f.split_type === 'equal' ? (
                                        <span className="sm muted">{cents ? usd(equal[idx]) : ''}</span>
                                    ) : (
                                        <input
                                            className="shareamt"
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="0.01"
                                            aria-label={'Amount for ' + p.first}
                                            value={f.shares[p.id] ?? ''}
                                            placeholder="0.00"
                                            onChange={(e) => setF({ ...f, shares: { ...f.shares, [p.id]: e.target.value } })}
                                        />
                                    ))}
                            </label>
                        );
                    })}
                </div>
                {f.split_type === 'exact' && cents > 0 && (
                    <div className={'xs ' + (exactSum === cents ? 'muted' : 'err')}>
                        {exactSum === cents ? 'Adds up.' : `${usd(exactSum)} of ${usd(cents)} assigned · ${usd(cents - exactSum)} ${cents - exactSum > 0 ? 'left' : 'too much'}`}
                    </div>
                )}
                {(err('travelers') || err('shares')) && <div className="err">{err('travelers') || err('shares')}</div>}
            </div>
            <div className="row">
                <button className="btn" disabled={busy || !f.title.trim() || !f.category || cents <= 0 || !picked.length || (f.split_type === 'exact' && exactSum !== cents)} onClick={save}>
                    {edit ? 'Save' : 'Add expense'}
                </button>
                <button className="btn ghost" onClick={onClose}>
                    Cancel
                </button>
                {missing.length > 0 && <span className="xs muted">Add {missing.length > 1 ? missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1] : missing[0]}.</span>}
            </div>
        </div>
    );
}

function ExpenseRow({ t, e, onEdit }: { t: Trip; e: Expense; onEdit: () => void }) {
    const [, cat, tag] = CATS.find(([k]) => k === e.category) ?? CATS[CATS.length - 1];
    const who = e.shares.length;
    return (
        <div className="exrow">
            <span className={'excat ' + e.category} title={cat} aria-hidden="true">
                {tag}
            </span>
            <div className="grow" style={{ minWidth: 0 }}>
                <b>{e.title}</b>
                <div className="xs muted">
                    {cat} · <Who t={t} id={e.paidBy}>{e.paidByName}</Who> paid · {fd(e.date, { month: 'short', day: 'numeric' })} · {e.split === 'exact' ? 'exact amounts for ' : 'split '}
                    {who === 1 ? <Who t={t} id={e.shares[0].id}>{e.shares[0].name}</Who> : e.split === 'exact' ? who + ' people' : who + ' ways'}
                </div>
                {e.note && <div className="xs exnote">{e.note}</div>}
            </div>
            <b className="examt">{usd(e.amount)}</b>
            {e.canManage && (
                <MoreMenu
                    label={'More for ' + e.title}
                    items={[
                        { label: 'Edit', onSelect: onEdit },
                        { label: 'Delete', danger: true, onSelect: () => confirm(`Delete “${e.title}”?`) && act('delete', `/expenses/${e.id}`) },
                    ]}
                />
            )}
        </div>
    );
}

/** "Pay with…" for one payment: links that open the service, or details to copy (Zelle, Wise). */
export function PayWith({ options, to }: { options: PayOption[]; to: string }) {
    const toast = useToast();
    const amount = '$' + options[0].amount;
    return (
        <div className="paywith">
            <span className="xs muted">Pay {to} with</span>
            <div className="wrap" style={{ gap: 6 }}>
                {options.map((o) =>
                    o.url ? (
                        <a
                            key={o.kind}
                            className={'btn ghost sm payopt ' + o.kind}
                            href={o.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={o.prefilled ? `Opens ${o.label} with ${amount} filled in` : `Opens ${o.label}; enter ${amount}`}
                        >
                            {o.label}
                            {!o.prefilled && <span className="xs"> · enter {amount}</span>}
                        </a>
                    ) : (
                        <span key={o.kind} className="chip payopt">
                            {o.label}: {o.handle}
                            <button type="button" className="linkish xs" onClick={() => copy(o.handle, toast, `${o.label} details copied.`)}>
                                Copy
                            </button>
                            <button type="button" className="linkish xs" onClick={() => copy(o.amount, toast, `${amount} copied.`)}>
                                Copy {amount}
                            </button>
                        </span>
                    ),
                )}
            </div>
        </div>
    );
}

function SettleUp({ t, m }: { t: Trip; m: Money }) {
    const hasFamilies = m.families.some((f) => f.adults.length > 0);
    const [by, setBy] = useState<'person' | 'family'>(hasFamilies ? m.settleBy : 'person');
    const family = by === 'family' && hasFamilies;
    const myFamily = m.families.find((f) => f.adults.some((a) => a.id === m.me));
    // One list of rows and payments, whichever way the group settles.
    const rows = family
        ? m.familyBalances.map((u) => ({
              key: u.key,
              title: u.name,
              mine: u.family ? u.family === myFamily?.id : u.lead === m.me,
              sub: (u.family ? u.members.join(', ') + ' · ' : u.members.length > 1 ? 'incl. ' + u.members.slice(1).join(', ') + ' · ' : '') + `Paid ${usd(u.paid)} · Share ${usd(u.share)}`,
              moved: u.sent || u.received,
              balance: u.balance,
          }))
        : m.balances.map((b) => ({
              key: 't' + b.id,
              title: b.first,
              mine: b.id === m.me,
              sub: (b.minors.length ? 'incl. ' + b.minors.join(', ') + ' · ' : '') + `Paid ${usd(b.paid)} · Share ${usd(b.share)}`,
              moved: b.sent || b.received,
              balance: b.balance,
          }));
    const pays = family
        ? m.familyTransfers.map((x) => ({
              ...x,
              key: x.fromUnit + '-' + x.toUnit,
              family: x.fromUnit.startsWith('f'),
              via: x.fromUnit.startsWith('f') || x.toUnit.startsWith('f') ? `${x.fromLead} pays ${x.toLead}` : '',
          }))
        : m.transfers.map((x) => ({ ...x, key: x.from + '-' + x.to, family: false, via: '' }));
    const owedToMe = family ? !!myFamily && m.familyTransfers.some((x) => x.toUnit === 'f' + myFamily.id) : m.transfers.some((x) => x.to === m.me);
    const youPay = (x: { from: number }) => !family && x.from === m.me;
    const youGet = (x: { to: number }) => !family && x.to === m.me;
    return (
        <div className="stack">
            <div className="card stack">
                <div className="row between">
                    <h3>Settle up</h3>
                    <a className="btn ghost sm" href={`/trips/${t.id}/settle-up?by=${family ? 'family' : 'person'}`} target="_blank" rel="noopener">
                        Print summary
                    </a>
                </div>
                {hasFamilies && (
                    <div className="row between" style={{ gap: 8 }}>
                        <div className="seg" role="group" aria-label="Settle up by">
                            <button type="button" aria-pressed={!family} onClick={() => setBy('person')}>
                                By person
                            </button>
                            <button type="button" aria-pressed={family} onClick={() => setBy('family')}>
                                By family
                            </button>
                        </div>
                        {m.canFamilies && t.can.addExpense && by !== m.settleBy && (
                            <button type="button" className="linkish xs" onClick={() => act('patch', `/trips/${t.id}/settle-by`, { by })}>
                                Make this the trip default
                            </button>
                        )}
                    </div>
                )}
                <div className="balances">
                    {rows.map((b) => (
                        <div key={b.key} className="balrow">
                            <div className="grow" style={{ minWidth: 0 }}>
                                <b>
                                    <Who t={t} id={b.key}>{b.title}</Who>
                                </b>
                                {b.mine && <span className="muted"> (you)</span>}
                                <div className="xs muted">{b.sub}</div>
                            </div>
                            <div className={'balamt ' + (b.balance > 0 ? 'pos' : b.balance < 0 ? 'neg' : 'muted')}>
                                {b.balance === 0 ? (
                                    'Settled'
                                ) : (
                                    <>
                                        <span className="xs">{b.balance > 0 ? 'Gets back' : 'Owes'}</span>
                                        <b>{usd(Math.abs(b.balance))}</b>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
                {rows.some((b) => b.moved) && <p className="xs muted">Balances include payments already made.</p>}
            </div>
            {m.myPayDetails === false && owedToMe && (
                <div className="warnbox">
                    People owe you money. <a href={`/travelers/${m.me}`}>Add how they can pay you back</a> (Venmo, PayPal, Zelle and more) so they get one-tap payment buttons.
                </div>
            )}
            {m.expenses.length > 0 && (
                <div className="card stack" id="settle-payments" style={{ scrollMarginTop: 20 }}>
                    <h3>{pays.length ? `${pays.length} ${pays.length === 1 ? 'payment' : 'payments'} to square up` : 'Everyone is settled up'}</h3>
                    {pays.map((x) => (
                        <div key={x.key} className="payblock">
                            <div className="row between payrow">
                                <span className="sm">
                                    <b>{youPay(x) ? 'You' : family ? x.fromName : <Who t={t} id={x.from}>{x.fromName}</Who>}</b> {youPay(x) || x.family ? 'pay' : 'pays'} <b>{youGet(x) ? 'you' : family ? x.toName : <Who t={t} id={x.to}>{x.toName}</Who>}</b>
                                    {x.via && (
                                        <span className="xs muted" style={{ display: 'block' }}>
                                            {x.via}
                                        </span>
                                    )}
                                </span>
                                <span className="row" style={{ gap: 8 }}>
                                    <b>{usd(x.amount)}</b>
                                        {x.canMark && t.can.addExpense && (
                                        <button className="btn sm" onClick={() => act('post', `/trips/${t.id}/settlements`, { from: x.from, to: x.to, amount: (x.amount / 100).toFixed(2) })}>
                                            Mark as paid
                                        </button>
                                    )}
                                </span>
                            </div>
                            {x.pay.length > 0 && <PayWith options={x.pay} to={x.toName} />}
                        </div>
                    ))}
                    {m.payments.length > 0 && (
                        <details className="ed">
                            <summary className="linkish xs">Payments made ({m.payments.length})</summary>
                            <div className="stack" style={{ gap: 6 }}>
                                {m.payments.map((p) => (
                                    <div key={p.id} className="row between sm">
                                        <span>
                                            {fd(p.at.slice(0, 10), { month: 'short', day: 'numeric' })}: <Who t={t} id={p.from}>{p.fromName}</Who> paid <Who t={t} id={p.to}>{p.toName}</Who> {usd(p.amount)}
                                        </span>
                                        {m.canSettle && (
                                            <button className="btn ghost sm" onClick={() => confirm('Undo this payment?') && act('delete', `/settlements/${p.id}`)}>
                                                Undo
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </details>
                    )}
                </div>
            )}
            {m.billing.length > 0 && (
                <div className="card stack">
                    <h3>Children’s shares</h3>
                    <p className="xs muted">A child’s share of each expense is added to an adult on the trip.</p>
                    {m.billing.map((b) => (
                        <div key={b.id} className="row between sm">
                            <span>
                                <Who t={t} id={b.id}>{b.name}</Who>
                            </span>
                            {m.canSettle && t.can.addExpense ? (
                                <select
                                    style={{ width: 170 }}
                                    aria-label={'Who pays for ' + b.name}
                                    value={b.adult}
                                    onChange={(e) => act('patch', `/trips/${t.id}/travelers/${b.id}/billing`, { adult: Number(e.target.value) })}
                                >
                                    {m.adults.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <span className="muted">
                                    billed to <Who t={t} id={b.adult}>{m.adults.find((a) => a.id === b.adult)?.name ?? '—'}</Who>
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

type Show = 'all' | 'mine' | 'paid';

export function ExpensesTab({ trip: t, view = 'expenses', go }: { trip: Trip; view?: 'expenses' | 'settle'; go?: Go }) {
    const m = t.money!;
    // "+ Add > Add an expense" arrives with ?add=expense and opens the form straight away.
    const [form, setForm] = useState<null | 'new' | number>(() => (new URLSearchParams(window.location.search).get('add') === 'expense' && t.can.addExpense ? 'new' : null));
    const [show, setShow] = useState<Show>('all');
    const [importing, setImporting] = useState(false);
    const total = m.expenses.reduce((n, e) => n + e.amount, 0);
    const mine = m.balances.find((b) => b.id === m.me);
    const paidByMe = m.expenses.filter((e) => e.paidBy === m.me);
    const canAdd = t.can.addExpense && (m.me !== null || m.canSettle);
    const editing = typeof form === 'number' ? m.expenses.find((e) => e.id === form) : undefined;
    // My expenses = ones I paid, or that cover me or a child billed to me.
    const involvesMe = (e: Expense) => e.paidBy === m.me || e.shares.some((s) => s.id === m.me || s.chargedTo === m.me);
    const list = show === 'mine' ? m.expenses.filter(involvesMe) : show === 'paid' ? paidByMe : m.expenses;
    // Follows the trip's settle-up default (by person or by family).
    const toSettle = m.settleBy === 'family' && m.families.some((f) => f.adults.length) ? m.familyTransfers.length : m.transfers.length;
    const pick = (k: Show) => setShow(show === k && k !== 'all' ? 'all' : k);
    const toPayments = () => (go ? go('money', 'settle') : document.getElementById('settle-payments')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    if (view === 'settle') return <SettleUp t={t} m={m} />;
    // Where the money went, by category, biggest first.
    const byCat = CATS.map(([k, l]) => [k, l, m.expenses.filter((e) => e.category === k).reduce((n, e) => n + e.amount, 0)] as const)
        .filter(([, , n]) => n > 0)
        .sort((a, b) => b[2] - a[2]);
    return (
        <div className="layout">
            <div className="stack">
                <OnSubBar>
                    <div className="stats" role="group" aria-label="Show expenses">
                        <button type="button" className="stat statbtn" aria-pressed={show === 'all'} onClick={() => pick('all')}>
                            <b>{usd(total)}</b>
                            <span>Spent together · all</span>
                        </button>
                        <button type="button" className="stat statbtn" aria-pressed={show === 'mine'} disabled={!mine} onClick={() => pick('mine')}>
                            <b className={mine && mine.balance > 0 ? 'pos' : mine && mine.balance < 0 ? 'neg' : ''}>{mine ? usd(Math.abs(mine.balance)) : '—'}</b>
                            <span>{!mine ? 'Not traveling' : mine.balance > 0 ? 'You get back' : mine.balance < 0 ? 'You owe' : 'You are settled'}</span>
                        </button>
                        <button type="button" className="stat statbtn" aria-pressed={show === 'paid'} disabled={!mine} onClick={() => pick('paid')}>
                            <b>{usd(paidByMe.reduce((n, e) => n + e.amount, 0))}</b>
                            <span>
                                Paid by you · {paidByMe.length} {paidByMe.length === 1 ? 'expense' : 'expenses'}
                            </span>
                        </button>
                        <button type="button" className="stat statbtn" disabled={!m.expenses.length} onClick={toPayments}>
                            <b>{toSettle}</b>
                            <span>Payments to settle</span>
                        </button>
                    </div>
                </OnSubBar>
                {form === 'new' || editing ? (
                    <ExpenseForm key={editing?.id ?? 'new'} t={t} m={m} edit={editing} onClose={() => setForm(null)} />
                ) : (
                    canAdd && (
                        <div className="row">
                            <button className="btn coral" onClick={() => setForm('new')}>
                                + Add expense
                            </button>
                            <button className="btn ghost" onClick={() => setImporting(true)}>
                                Import from Excel or CSV
                            </button>
                        </div>
                    )
                )}
                {show !== 'all' && (
                    <div className="row between sm">
                        <span className="muted">
                            {show === 'mine' ? 'Expenses you paid or share in' : 'Expenses you paid'} · {list.length} of {m.expenses.length}
                        </span>
                        <button type="button" className="linkish xs" onClick={() => setShow('all')}>
                            Show all
                        </button>
                    </div>
                )}
                <div className="card stack" style={{ gap: 0 }}>
                    {list.length ? (
                        list.map((e) => <ExpenseRow key={e.id} t={t} e={e} onEdit={() => (setForm(e.id), window.scrollTo({ top: 0, behavior: 'smooth' }))} />)
                    ) : (
                        <p className="muted sm">{m.expenses.length ? 'Nothing here yet.' : 'No shared expenses yet. When someone pays for the group, add it here and Merrymile works out who owes whom.'}</p>
                    )}
                </div>
            </div>
            <aside className="stack">
                <div className="card stack">
                    <h2>Your balance</h2>
                    <div className="row between">
                        <span className="muted">{!mine ? 'Not traveling' : mine.balance > 0 ? 'You get back' : mine.balance < 0 ? 'You owe' : 'You are settled'}</span>
                        <b className={'bignum ' + (mine && mine.balance > 0 ? 'pos' : mine && mine.balance < 0 ? 'neg' : '')}>{mine ? usd(Math.abs(mine.balance)) : '—'}</b>
                    </div>
                    <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={toPayments}>
                        See Settle up{toSettle ? ` · ${toSettle} open` : ''}
                    </button>
                </div>
                {byCat.length > 0 && (
                    <div className="card stack">
                        <h2>Where it went</h2>
                        {byCat.map(([k, l, n]) => (
                            <div key={k} className="catline">
                                <div className="row between sm">
                                    <span>{l}</span>
                                    <b>{usd(n)}</b>
                                </div>
                                <div className="bar" aria-hidden="true">
                                    <i style={{ width: Math.max(3, Math.round((n / total) * 100)) + '%' }}></i>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </aside>
            {importing && <ExpenseImport t={t} onClose={() => setImporting(false)} />}
        </div>
    );
}
