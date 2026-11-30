import { Star } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function StarRating({
  value,
  count,
  format = 'card',
  className,
}: {
  value: number;
  count: number;
  format?: 'card' | 'detail';
  className?: string;
}) {
  if (count === 0) {
    if (format === 'card') return null;
    return <p className={cn('text-sm text-muted', className)}>No ratings yet. Be the first.</p>;
  }
  const average = value.toFixed(1);
  const noun = count === 1 ? 'rating' : 'ratings';
  const spoken = `Rated ${average} out of 5 from ${count} ${noun}`;
  if (format === 'detail') {
    return (
      <span className={cn('inline-flex items-center gap-1.5 text-sm text-fg', className)}>
        <Star
          aria-hidden="true"
          size={16}
          strokeWidth={1.75}
          className="fill-accent text-accent-ink"
        />
        <span aria-hidden="true">
          {average} · {count} {noun}
        </span>
        <span className="sr-only">{spoken}</span>
      </span>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm', className)}>
      <Star
        aria-hidden="true"
        size={13}
        strokeWidth={1.75}
        className="fill-accent text-accent-ink"
      />
      <span aria-hidden="true">
        <span className="font-semibold text-fg">{average}</span>{' '}
        <span className="text-muted">({count})</span>
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}

type Rating = 1 | 2 | 3 | 4 | 5;
const STARS: Rating[] = [1, 2, 3, 4, 5];

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * One native radio group. Arrow keys only move the shown value; a click, Enter, Space or
 * focus leaving the group commits it (D1), and only when it differs from `value`.
 */
export function StarRatingInput({
  value,
  onCommit,
  busy = false,
  legend,
  note,
  describedBy,
  resetKey = 0,
}: {
  value: number | null;
  onCommit: (value: Rating) => void;
  busy?: boolean;
  legend: string;
  note: ReactNode;
  describedBy?: string;
  /**
   * Change it to show `value` again, e.g. when a save fails. A failure can land before any
   * render with `busy` set, so the busy-to-idle reset below can't be relied on alone.
   */
  resetKey?: number;
}) {
  const name = useId();
  const noteId = useId();
  const [shown, setShown] = useState(value ?? 0);
  const [hover, setHover] = useState<number | null>(null);
  const [seen, setSeen] = useState({ value, busy, resetKey });
  const arrowing = useRef(false);

  // Show the committed value again whenever it changes, a save ends or the parent asks.
  if (seen.value !== value || seen.busy !== busy || seen.resetKey !== resetKey) {
    const reset = seen.resetKey !== resetKey;
    setSeen({ value, busy, resetKey });
    if (!busy || reset) {
      setShown(value ?? 0);
      setHover(null);
    }
  }

  function commit(next: number) {
    if (busy || next < 1 || next === (value ?? 0)) return;
    onCommit(next as Rating);
  }

  function keyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    const target = event.target;
    // Only the stars act on keys; a button in the note keeps its own Enter and Space.
    if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
    if (ARROWS.has(event.key)) {
      arrowing.current = true;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commit(shown);
    } else if (event.key === ' ' && target.checked) {
      // Space on an unchecked star checks it natively and commits through onChange.
      event.preventDefault();
      commit(shown);
    }
  }

  const display = hover ?? shown;

  return (
    // The handlers only listen for events bubbling up from the radios inside.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <fieldset
      className="m-0 min-w-0 border-0 p-0"
      aria-busy={busy || undefined}
      aria-describedby={describedBy ?? noteId}
      onKeyDown={keyDown}
      onKeyUp={() => {
        arrowing.current = false;
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        arrowing.current = false;
        setHover(null);
        commit(shown);
      }}
    >
      <legend className="mb-1 p-0 text-sm font-semibold text-fg">{legend}</legend>
      <div className="-ml-2.5 flex" onMouseLeave={() => setHover(null)}>
        {STARS.map((n) => (
          <label
            key={n}
            className="relative grid size-11 cursor-pointer place-items-center"
            onMouseEnter={() => setHover(n)}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={shown === n}
              onChange={() => {
                setShown(n);
                setHover(null);
                if (!arrowing.current) commit(n);
              }}
              className="peer sr-only"
              aria-label={n === 1 ? '1 star' : `${n} stars`}
            />
            <Star
              aria-hidden="true"
              size={24}
              strokeWidth={1.75}
              className={cn(
                'rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-accent-ink motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-friendly',
                n <= display ? 'fill-accent text-accent-ink' : 'text-muted',
              )}
            />
          </label>
        ))}
      </div>
      <div id={noteId}>{note}</div>
    </fieldset>
  );
}
