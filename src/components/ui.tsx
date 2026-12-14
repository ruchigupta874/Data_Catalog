import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '../lib/cn';
import { IconAlert, IconCheck, IconInfo, IconX } from './icons';
import type { SourceId } from '../domain/types';
import { sourceName } from '../domain/sources';
import { initials } from '../domain/people';
import { useStore } from '../store/store';

/* ---------------- Buttons ---------------- */

type Variant = 'default' | 'primary' | 'ok' | 'warn' | 'ghost';
type Size = 'sm' | 'md';

const VARIANT: Record<Variant, string> = {
  default: 'border border-line-strong bg-white text-ink hover:bg-slate-50 hover:border-slate-400',
  primary: 'border border-brand-600 bg-brand-600 text-white hover:bg-brand-700 hover:border-brand-700',
  ok: 'border border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800',
  warn: 'border border-amber-700 bg-amber-700 text-white hover:bg-amber-800',
  ghost: 'border border-transparent bg-transparent text-ink-2 hover:bg-slate-100',
};
const SIZE: Record<Size, string> = {
  sm: 'h-[30px] px-2.5 text-xs',
  md: 'h-9 px-3.5 text-[13px]',
};
const BTN = 'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export function Button({
  variant = 'default',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={cn(BTN, VARIANT[variant], SIZE[size], className)} {...rest} />;
}

export function LinkButton({ variant = 'default', size = 'md', className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={cn(BTN, VARIANT[variant], SIZE[size], 'no-underline', className)} {...rest} />;
}

/* ---------------- Chips and tags ---------------- */

export type Tone = 'neutral' | 'ok' | 'warn' | 'err' | 'info' | 'brand' | 'dash' | 'ai';
const TONE: Record<Tone, string> = {
  neutral: 'bg-slate-100 border-slate-200 text-ink-2',
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  warn: 'bg-amber-50 border-amber-300 text-amber-800',
  err: 'bg-red-50 border-red-200 text-red-700',
  info: 'bg-blue-50 border-blue-200 text-blue-700',
  brand: 'bg-brand-50 border-brand-200 text-brand-800',
  dash: 'bg-white border-dashed border-line-strong text-muted',
  ai: 'bg-violet-50 border-violet-200 text-violet-800',
};

export function Chip({ tone = 'neutral', children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex h-[22px] items-center gap-1 rounded-md border px-2 text-xs font-semibold whitespace-nowrap', TONE[tone], className)}>
      {children}
    </span>
  );
}

export function SourceTag({ id, className }: { id: SourceId; className?: string }) {
  return (
    <span
      title={sourceName(id)}
      className={cn('inline-flex h-5 min-w-6 items-center justify-center rounded-[5px] border border-line-strong bg-white px-1.5 font-mono text-[10px] font-bold text-ink-2', className)}
    >
      {id}
    </span>
  );
}

export function AssumptionChip() {
  return (
    <span title="An open decision from the brief, given a default for now" className="inline-flex h-5 items-center rounded-md border border-slate-200 bg-slate-100 px-1.5 text-[11px] font-semibold text-ink-2">
      Assumption
    </span>
  );
}

/* ---------------- Layout pieces ---------------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border border-line bg-white', className)}>{children}</div>;
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('text-[11px] font-bold tracking-wider text-muted uppercase', className)}>{children}</span>;
}

export function PageTitle({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex min-w-[280px] flex-1 flex-col gap-0.5">
        <h1 className="m-0 text-[22px] leading-[30px] font-bold">{title}</h1>
        {subtitle && <p className="m-0 text-[13px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type BannerTone = 'warn' | 'err' | 'info' | 'ok';
const BANNER: Record<BannerTone, { box: string; icon: string; text: string }> = {
  warn: { box: 'bg-amber-50 border-amber-300', icon: 'bg-amber-100 text-amber-700', text: 'text-amber-900' },
  err: { box: 'bg-red-50 border-red-200', icon: 'bg-red-100 text-red-700', text: 'text-red-900' },
  info: { box: 'bg-blue-50 border-blue-200', icon: 'bg-blue-100 text-blue-700', text: 'text-blue-900' },
  ok: { box: 'bg-emerald-50 border-emerald-200', icon: 'bg-emerald-100 text-emerald-700', text: 'text-emerald-900' },
};

export function Banner({ tone, title, children, actions, icon }: { tone: BannerTone; title?: ReactNode; children?: ReactNode; actions?: ReactNode; icon?: ReactNode }) {
  const t = BANNER[tone];
  const defaultIcon = tone === 'ok' ? <IconCheck size={18} strokeWidth={2.5} /> : tone === 'info' ? <IconInfo size={18} /> : <IconAlert size={18} />;
  return (
    <div role={tone === 'err' ? 'alert' : 'status'} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3.5', t.box)}>
      <div className={cn('flex size-[34px] shrink-0 items-center justify-center rounded-[9px]', t.icon)}>{icon ?? defaultIcon}</div>
      <div className={cn('flex min-w-[260px] flex-1 flex-col gap-0.5 text-[13px] leading-[19px]', t.text)}>
        {title && <b className="text-sm">{title}</b>}
        {children && <div>{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong bg-white px-6 py-9 text-center">
      {icon && <div className="flex size-[34px] items-center justify-center rounded-[9px] bg-brand-100 text-brand-600">{icon}</div>}
      <b className="text-[15px]">{title}</b>
      {children && <div className="max-w-md text-[13px] text-muted">{children}</div>}
    </div>
  );
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size < 28 ? 10 : 12 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800"
    >
      {initials(name)}
    </span>
  );
}

export function Person({ name }: { name: string }) {
  if (!name) return <span className="text-muted">Not set</span>;
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <Avatar name={name} size={22} />
      {name}
    </span>
  );
}

/* ---------------- Progress ---------------- */

export function Bar({ pct, width = 64 }: { pct: number; width?: number }) {
  const color = pct >= 100 ? 'bg-emerald-600' : pct < 50 ? 'bg-amber-600' : 'bg-brand-600';
  return (
    <span className="inline-block h-1.5 overflow-hidden rounded-full bg-slate-200" style={{ width }} role="img" aria-label={`${pct}% complete`}>
      <span className={cn('block h-full', color)} style={{ width: `${Math.min(100, pct)}%` }} />
    </span>
  );
}

export function Ring({ pct, size = 60 }: { pct: number; size?: number }) {
  const color = pct >= 100 ? '#047857' : '#4f46e5';
  return (
    <div
      role="img"
      aria-label={`${pct}% complete`}
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(${color} 0 ${pct}%, #e2e8f0 ${pct}% 100%)` }}
    >
      <div
        className="flex items-center justify-center rounded-full bg-white text-[13px] font-extrabold"
        style={{ width: size - 14, height: size - 14, color: pct >= 100 ? '#047857' : undefined }}
      >
        {pct}%
      </div>
    </div>
  );
}

/* ---------------- Tables ---------------- */

export const TABLE = 'w-full border-separate border-spacing-0 overflow-clip rounded-xl border border-line bg-white text-[13px] leading-[18px]';
export const TH = 'border-b border-line bg-slate-50 px-3 py-2.5 text-left text-[11px] font-bold tracking-wider whitespace-nowrap text-muted uppercase';
export const TD = 'border-b border-slate-100 px-3 py-3 align-middle';

/* ---------------- Form controls ---------------- */

export const INPUT = 'w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-[13px] text-ink outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function FilterChip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold',
        active ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line-strong bg-white text-ink-2 hover:border-slate-400',
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- Dialog ---------------- */

export function Dialog({ title, onClose, children, footer, width = 560 }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])');
    first?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl bg-white shadow-2xl" style={{ maxWidth: width }}>
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <h2 className="m-0 flex-1 text-[17px] font-bold">{title}</h2>
          <button type="button" data-close aria-label="Close" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-slate-100">
            <IconX size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Toasts ---------------- */

export function Toaster() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-[360px] max-w-[calc(100vw-40px)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'pointer-events-auto flex items-start gap-3 rounded-xl border bg-white px-4 py-3 text-[13px] shadow-lg',
            t.tone === 'ok' && 'border-emerald-200',
            t.tone === 'info' && 'border-blue-200',
            t.tone === 'warn' && 'border-amber-300',
            t.tone === 'err' && 'border-red-200',
          )}
        >
          <span className={cn('mt-0.5', t.tone === 'ok' ? 'text-emerald-700' : t.tone === 'info' ? 'text-blue-700' : t.tone === 'warn' ? 'text-amber-700' : 'text-red-700')}>
            {t.tone === 'ok' ? <IconCheck size={16} strokeWidth={2.5} /> : t.tone === 'info' ? <IconInfo size={16} /> : <IconAlert size={16} />}
          </span>
          <span className="flex-1">{t.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="text-muted hover:text-ink">
            <IconX size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
