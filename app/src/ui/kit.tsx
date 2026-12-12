import type { ButtonHTMLAttributes, CSSProperties, ReactNode, Ref } from 'react';

export function Panel({ title, description, children, actions, className = '', style, icon, aside }: { title?: string; description?: string; children?: ReactNode; actions?: ReactNode; className?: string; style?: CSSProperties; icon?: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-label={title} style={style} className={`panel rounded-panel bg-surface border border-surface-raised p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-col gap-[var(--space-md)] ${className}`}>
      {title && (
        <header>
          <div className="flex items-center gap-[var(--space-sm)]">
            {icon}
            <h2 className="flex-1">{title}</h2>
            {aside}
          </div>
          {description && <p className="text-text-muted text-[length:var(--size-caption)] m-0">{description}</p>}
        </header>
      )}
      {children}
      {actions && <div className="flex flex-wrap gap-[var(--space-sm)]">{actions}</div>}
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'link';
export function Button({ variant = 'secondary', className = '', icon, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode; ref?: Ref<HTMLButtonElement> }) {
  const base = 'inline-flex items-center justify-center gap-[var(--space-xs)] min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control font-[number:var(--weight-medium)] transition-colors duration-[var(--motion-state)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const styles: Record<Variant, string> = {
    primary: 'bg-accent text-on-accent border border-accent',
    secondary: 'bg-transparent text-text border border-border hover:border-text',
    link: 'bg-transparent text-accent underline-offset-4 hover:underline px-0'
  };
  return <button type="button" className={`${base} ${styles[variant]} ${className}`} {...p}>{icon}{children}</button>;
}

export function Swatch({ colour, size = 12 }: { colour: string; size?: number }) {
  return <span aria-hidden className="swatch inline-block rounded-full shrink-0" style={{ width: size, height: size, background: `var(--subject-${colour})` }} />;
}

export function Alert({ children, tone = 'danger' }: { children: ReactNode; tone?: 'danger' | 'warning' | 'success' }) {
  return (
    <div role="status" className="rounded-control border p-[var(--space-md)]" style={{ borderColor: `var(--${tone})`, color: `var(--${tone})` }}>
      {children}
    </div>
  );
}

export function Field({ label, children, error }: { label: string; children: ReactNode; error?: string | null }) {
  return (
    <label className="flex flex-col gap-[var(--space-xs)] text-[length:var(--size-caption)] text-text-muted">
      {label}
      {children}
      {error && <span className="text-danger">{error}</span>}
    </label>
  );
}

export const inputClass = 'min-h-[var(--layout-target)] rounded-control border border-border bg-canvas text-text px-[var(--space-md)] text-[length:var(--size-body)]';

/** Tint and elevation for the one live session card. */
export const activeCard = (colour: string): CSSProperties => ({ background: `var(--tint-panel-${colour})`, boxShadow: 'var(--active-elevation)' });

/**
 * Subject instrument beside the clock. fraction = remaining share of a timed block (drawn
 * clockwise from twelve); null = static open arc with a gap at twelve. Decorative only.
 */
export function Instrument({ colour, fraction, dashed = false, size = 'var(--instrument-diameter)' }: { colour: string; fraction: number | null; dashed?: boolean; size?: string }) {
  const r = 45;
  const c = 2 * Math.PI * r;
  const shown = fraction === null ? 0.9 : Math.max(0, Math.min(1, fraction));
  const offset = fraction === null ? -c * 0.05 : 0;
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="instrument shrink-0" style={{ width: size, height: size }}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border)" strokeOpacity={0.35} strokeWidth={1} />
      <circle
        cx="50" cy="50" r={r} fill="none"
        stroke={dashed ? 'var(--text-muted)' : `var(--subject-${colour})`}
        strokeWidth={dashed ? 1.5 : 3}
        strokeLinecap="round"
        strokeDasharray={dashed ? '3 4' : `${shown * c} ${c}`}
        strokeDashoffset={offset}
        transform="rotate(-90 50 50)"
        style={{ transition: 'stroke-dasharray var(--motion-state)' }}
      />
    </svg>
  );
}

export function LevelMeter({ level, into, needed }: { level: number; into: number; needed: number }) {
  return (
    <div className="flex flex-col gap-[var(--space-xs)]">
      <span className="self-start rounded-control px-[var(--space-sm)] py-[2px] text-[length:var(--size-caption)] font-[number:var(--weight-semibold)]" style={{ color: 'var(--level-ink)', background: 'var(--level-surface)' }}>
        Level {level}
      </span>
      {needed > 0 && (
        <div role="img" aria-label={`Level ${level}: ${into} of ${needed} XP`} className="h-2 w-full rounded-full overflow-hidden border border-border" style={{ background: 'var(--xp-track)' }}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (into / needed) * 100)}%`, background: 'var(--xp-fill)', transition: 'width var(--motion-state)' }} />
        </div>
      )}
      <span className="text-text-muted text-[length:var(--size-caption)] clock">{into} / {needed} XP</span>
    </div>
  );
}
