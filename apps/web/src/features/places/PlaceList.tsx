import type { PlaceDTO } from '@itsadate/shared';
import { ExternalLink } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatDistance } from '../../lib/labels';

/** The host without "www.", or null when the address isn't a usable URL. */
function hostOf(website: string): string | null {
  try {
    return new URL(website).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function PlaceList({
  places,
  active,
  onActive,
  id,
}: {
  places: PlaceDTO[];
  active: number | null;
  onActive: (i: number | null) => void;
  id?: string;
}) {
  return (
    <ol id={id} className="m-0 flex list-none flex-col p-0">
      {places.map((place, i) => {
        const host = place.website ? hostOf(place.website) : null;
        return (
          <li
            key={`${place.name}-${place.lat}-${place.lng}`}
            data-active={active === i ? 'true' : undefined}
            onMouseEnter={() => onActive(i)}
            onMouseLeave={() => onActive(null)}
            onFocus={() => onActive(i)}
            onBlur={() => onActive(null)}
            className={cn(
              'relative grid grid-cols-[28px_minmax(0,1fr)] gap-3.5 rounded-md px-3 py-4',
              'motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-friendly',
              i > 0 &&
                active !== i &&
                active !== i - 1 &&
                'before:absolute before:inset-x-3 before:top-0 before:h-px before:bg-border before:content-[""]',
              active === i && 'bg-surface',
            )}
          >
            <span
              aria-hidden="true"
              className="mt-px grid size-7 place-items-center rounded-pill bg-fg text-xs font-semibold text-surface"
            >
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-body text-base font-semibold leading-[1.35] [overflow-wrap:anywhere]">
                  {place.name}
                </h3>
                <span className="shrink-0 text-sm font-semibold">
                  {formatDistance(place.distanceM)}
                </span>
              </div>
              {place.address && (
                <p className="text-sm text-muted [overflow-wrap:anywhere]">{place.address}</p>
              )}
              {place.website && host && (
                <a
                  href={place.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${host} (opens in a new tab)`}
                  className="inline-flex min-h-11 items-center gap-1 self-start rounded-[6px] text-sm font-semibold text-accent-ink hover:underline"
                >
                  {host}
                  <ExternalLink aria-hidden="true" size={14} strokeWidth={1.75} />
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
