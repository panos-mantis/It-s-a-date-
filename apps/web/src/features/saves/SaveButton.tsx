import type { IdeaDTO } from '@itsadate/shared';
import { Heart } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { useToast } from '../../components/ui';
import { cn } from '../../lib/cn';
import { useMe } from '../auth/api';
import { useToggleSave } from './api';

type Props = {
  idea: Pick<IdeaDTO, 'id' | 'title' | 'saved' | 'saveCount'>;
  variant: 'round' | 'pill';
  /** Replaces the button's own save request and toasts. */
  onToggle?: (next: boolean) => void;
};

const base = 'inline-flex min-h-11 items-center justify-center gap-1.5 text-fg';
const shapes = {
  // A 44px hit box that draws a 36px dot (see `heart`).
  round: 'size-11 rounded-pill',
  pill: 'rounded-pill bg-overlay pl-3 pr-3.5 text-sm font-semibold shadow-raised',
};

function peopleSaved(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? '1 person saved it' : `${count} people saved it`;
}

export function SaveButton({ idea, variant, onToggle }: Props) {
  const me = useMe();
  const toast = useToast();
  const toggle = useToggleSave(idea.id);
  const { pathname, search, hash } = useLocation();
  const descId = useId();
  // The idea whose save is in flight, held until the button has re-rendered after it settles: a
  // request can settle before React re-renders, and a click in that gap would still read the old
  // `idea.saved`. Keyed by id: if the button is re-used for another idea, the mutation key
  // changes, TanStack resets the observer, and the old onSettled never runs.
  const inFlight = useRef<{ id: string; settled: boolean } | null>(null);
  useEffect(() => {
    if (inFlight.current?.settled) inFlight.current = null;
  });
  const className = cn(base, shapes[variant]);

  const heart = (filled: boolean) => {
    const icon = (
      <Heart
        aria-hidden="true"
        size={18}
        strokeWidth={1.75}
        className={filled ? 'fill-accent-ink text-accent-ink' : 'text-fg'}
      />
    );
    return variant === 'round' ? (
      <span className="grid size-9 place-items-center rounded-pill bg-overlay shadow-raised transition-colors hover:bg-surface">
        {icon}
      </span>
    ) : (
      icon
    );
  };
  const count = variant === 'pill' && <span aria-hidden="true">{idea.saveCount}</span>;

  if (me.data === null) {
    // Logged out nothing is saved: after a 401 the cache can still say `saved: true`.
    const next = encodeURIComponent(pathname + search + hash);
    return (
      <Link
        to={`/login?next=${next}&reason=save`}
        aria-label={`Log in to save ${idea.title}`}
        className={className}
      >
        {heart(false)}
        {count}
      </Link>
    );
  }

  const description = variant === 'pill' ? peopleSaved(idea.saveCount) : null;

  function click() {
    const next = !idea.saved;
    if (onToggle) {
      // The parent owns the request and its toasts, so the button can't tell when it settles;
      // no guard here (SavedTab hides the card on the first click anyway).
      onToggle(next);
      return;
    }
    // `toggle.isPending` comes from the last render: two clicks before a re-render would both
    // pass it with the same stale `idea.saved`. The ref is set synchronously.
    const id = idea.id;
    if (inFlight.current?.id === id) return;
    const flight = { id, settled: false };
    inFlight.current = flight;
    toggle.mutate(
      { save: next },
      {
        onSuccess: () =>
          next
            ? toast.show("Saved. You'll find it on your profile.", { tone: 'success' })
            : toast.show('Removed from your saved ideas.', { tone: 'info' }),
        onError: () => toast.show("We couldn't save that. Try again.", { tone: 'error' }),
        // Settling re-renders the button (isPending flips), and the effect above then clears it.
        onSettled: () => {
          flight.settled = true;
        },
      },
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Save ${idea.title}`}
        aria-pressed={idea.saved}
        aria-describedby={description ? descId : undefined}
        onClick={click}
        className={className}
      >
        {heart(idea.saved)}
        {count}
      </button>
      {description && (
        <span id={descId} className="sr-only">
          {description}
        </span>
      )}
    </>
  );
}
