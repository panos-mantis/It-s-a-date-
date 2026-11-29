import type { IdeaDTO } from '@itsadate/shared';
import { useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button, buttonClasses, Skeleton, StarRatingInput, useToast } from '../../components/ui';
import { useMe } from '../auth/api';
import { useClearRating, useSetRating } from './api';

const panel = 'flex flex-col gap-1 rounded-lg border border-border bg-surface p-5';

function LoggedOut() {
  const { pathname, search, hash } = useLocation();
  const next = encodeURIComponent(pathname + search + hash);
  return (
    <div className={`${panel} items-start gap-2`}>
      <p className="text-sm font-semibold text-fg">Your rating</p>
      <p className="text-sm text-muted">{"Rate it once you've tried it."}</p>
      <Link
        to={`/login?next=${next}&reason=rate`}
        className={buttonClasses({ variant: 'secondary', size: 'sm' })}
      >
        Log in to rate
      </Link>
    </div>
  );
}

export function RatingPanel({ idea }: { idea: IdeaDTO }) {
  const me = useMe();
  const toast = useToast();
  const setRating = useSetRating(idea.id);
  const clearRating = useClearRating(idea.id);
  const noteId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Bumped when a rating fails, so the stars show the old value again.
  const [resets, setResets] = useState(0);

  if (me.isPending) {
    return (
      <div className={panel} aria-hidden="true">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-11 w-48" />
      </div>
    );
  }
  if (me.data === null || me.data === undefined) return <LoggedOut />;

  const mine = idea.myRating;
  const saving = setRating.isPending;
  const busy = saving || clearRating.isPending;

  function rate(value: 1 | 2 | 3 | 4 | 5) {
    setRating.mutate(
      { value },
      {
        onSuccess: () => toast.show('Rating saved', { tone: 'success' }),
        onError: () => {
          setResets((n) => n + 1);
          toast.show("We couldn't save your rating. Try again.", { tone: 'error' });
        },
      },
    );
  }

  function remove() {
    if (busy) return;
    clearRating.mutate(undefined, {
      onSuccess: () => {
        toast.show('Rating removed', { tone: 'info' });
        // The button is gone now; keep keyboard users in the stars.
        root.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      },
      onError: () => toast.show("We couldn't remove your rating. Try again.", { tone: 'error' }),
    });
  }

  const message = saving ? (
    'Saving your rating…'
  ) : mine ? (
    <>
      You gave it <strong>{mine} out of 5</strong>. Pick a star to change it.
    </>
  ) : (
    'Pick a star to rate it.'
  );

  return (
    <div ref={root} className={panel}>
      <StarRatingInput
        value={mine}
        busy={busy}
        resetKey={resets}
        legend={mine ? 'Your rating' : 'Rate this idea'}
        describedBy={noteId}
        onCommit={rate}
        note={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Not a live region: the toast announces each outcome, and the stars' group reads
                this note as its description. */}
            <p id={noteId} className="text-sm text-muted [&_strong]:text-fg">
              {message}
            </p>
            {mine !== null && (
              <Button variant="ghost" size="sm" className="!px-0" onClick={remove}>
                Remove rating
              </Button>
            )}
          </div>
        }
      />
    </div>
  );
}
