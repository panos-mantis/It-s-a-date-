import type { PlaceDTO } from '@itsadate/shared';

export interface PlacesMapProps {
  places: PlaceDTO[];
  origin: { lat: number; lng: number };
  /** Index of the lit place (hovered or focused in the list), or null. */
  active: number | null;
  onActive: (i: number | null) => void;
}

/**
 * Stub: the figure, the legend and the attribution, with no map. Task 6 replaces the body with
 * Leaflet and keeps this props contract and the default export.
 */
export default function PlacesMap({ places }: PlacesMapProps) {
  return (
    <figure
      aria-label={`Map of the ${places.length} nearby places, numbered as in the list`}
      className="relative m-0 aspect-[4/3] overflow-hidden rounded-lg border border-border bg-surface-sunk"
    >
      <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-pill bg-overlay px-3 py-1 text-xs font-semibold shadow-raised">
        <span
          aria-hidden="true"
          className="size-3 rounded-pill bg-accent-ink ring-2 ring-surface outline outline-2 outline-accent-ink"
        />
        You are here
      </span>
      <figcaption className="absolute bottom-0 right-0 rounded-tl-sm bg-overlay px-2.5 py-1 text-xs text-fg">
        ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-ink underline"
        >
          OpenStreetMap
        </a>{' '}
        contributors
      </figcaption>
    </figure>
  );
}
