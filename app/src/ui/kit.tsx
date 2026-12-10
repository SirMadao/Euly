import type { ButtonHTMLAttributes, ReactNode } from 'react';

export function Panel({ title, description, children, actions, className = '' }: { title?: string; description?: string; children?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-panel bg-surface p-[var(--space-lg)] flex flex-col gap-[var(--space-md)] ${className}`}>
      {title && (
        <header>
          <h2>{title}</h2>
          {description && <p className="text-text-muted text-[length:var(--size-caption)] m-0">{description}</p>}
        </header>
      )}
      {children}
      {actions && <div className="flex flex-wrap gap-[var(--space-sm)]">{actions}</div>}
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'link';
export function Button({ variant = 'secondary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const base = 'min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control font-[number:var(--weight-medium)] transition-colors duration-[var(--motion-state)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const styles: Record<Variant, string> = {
    primary: 'bg-accent text-on-accent border border-accent',
    secondary: 'bg-transparent text-text border border-border hover:border-text',
    link: 'bg-transparent text-accent underline-offset-4 hover:underline px-0'
  };
  return <button type="button" className={`${base} ${styles[variant]} ${className}`} {...p} />;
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
