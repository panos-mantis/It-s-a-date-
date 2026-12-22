import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** The card every places state sits in. It replaces the compact card, so it uses the same chrome. */
export function PanelCard({
  children,
  className,
  compact = false,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  /** The collapsed card keeps 20px at every width, like the rating card above it. */
  compact?: boolean;
} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'>) {
  return (
    <section
      {...rest}
      className={cn(
        'scroll-mt-24 rounded-lg border border-border bg-surface p-5 @container',
        !compact && 'sm:p-8',
        className,
      )}
    >
      {children}
    </section>
  );
}

export const headingClasses =
  'text-xl font-medium leading-[1.2] tracking-[-0.01em] text-fg [overflow-wrap:anywhere] [&_em]:font-normal [&_em]:italic sm:text-[24px]';

/** An h2 that takes focus when it appears, so a screen reader hears the new state. */
export function FocusHeading({ id, children }: { id?: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <h2 ref={ref} id={id} tabIndex={-1} className={cn(headingClasses, 'outline-none')}>
      {children}
    </h2>
  );
}

/** A message panel (denied, empty, error): an icon, a focused heading and the rest. */
export function MessagePanel({
  icon: Icon,
  heading,
  headingId,
  role,
  children,
}: {
  icon: LucideIcon;
  heading: ReactNode;
  headingId: string;
  role?: 'alert';
  children?: ReactNode;
}) {
  return (
    <PanelCard aria-labelledby={headingId} role={role}>
      <div className="flex flex-col items-start gap-3">
        <Icon aria-hidden="true" size={32} strokeWidth={1.75} className="text-muted" />
        <FocusHeading id={headingId}>{heading}</FocusHeading>
        {children}
      </div>
    </PanelCard>
  );
}
