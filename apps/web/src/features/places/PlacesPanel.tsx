import type { IdeaDTO, PlaceDTO } from '@itsadate/shared';
import { LoaderCircle, LocateFixed, SearchX, WifiOff } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, Skeleton } from '../../components/ui';
import { cn } from '../../lib/cn';
import { PLACE_TYPE_PLURALS } from '../../lib/labels';
import { useMediaQuery } from '../../lib/use-media-query';
import { usePlaces } from './api';
import { LocationForm } from './LocationForm';
import { FocusHeading, headingClasses, MessagePanel, PanelCard } from './panel-parts';
import { PlaceList } from './PlaceList';
import { useGeolocation } from './use-geolocation';

const PlacesMap = lazy(() => import('./PlacesMap'));

const RADII = [3000, 5000, 10000] as const;
const PHONE_COUNT = 5;
const SLOW_MS = 15_000;

interface Origin {
  lat: number;
  lng: number;
  /** 'your location', or what the person typed. */
  label: string;
}

const km = (m: number) => `${m / 1000} km`;

function MapSkeleton() {
  return <Skeleton className="aspect-[4/3] w-full rounded-lg" />;
}

function ListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3.5 px-3 py-2">
          <Skeleton className="size-7 rounded-pill" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

const bodyGrid =
  'grid gap-6 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @2xl:items-start @2xl:gap-8';

function Waiting({ slow, onTypeInstead }: { slow: boolean; onTypeInstead: () => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <PanelCard aria-busy="true" aria-label="Places near you">
      <div className="flex flex-col items-start gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p
            ref={ref}
            role="status"
            tabIndex={-1}
            className="flex items-center gap-2 text-sm font-medium outline-none"
          >
            <LoaderCircle
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="motion-safe:animate-spin"
            />
            {slow ? 'This is taking longer than usual.' : 'Finding places near you…'}
          </p>
          {slow && (
            <Button variant="secondary" size="sm" onClick={onTypeInstead}>
              Search by city or postcode
            </Button>
          )}
        </div>
        <div className={cn(bodyGrid, 'w-full')} aria-hidden="true">
          <MapSkeleton />
          <ListSkeleton />
        </div>
      </div>
    </PanelCard>
  );
}

function Found({
  title,
  origin,
  radius,
  places,
  onRadius,
  onOther,
}: {
  title: ReactNode;
  origin: Origin;
  radius: number;
  /** Null while a new radius is loading. */
  places: PlaceDTO[] | null;
  onRadius: (r: number) => void;
  onOther: () => void;
}) {
  const phone = useMediaQuery('(max-width: 639px)');
  const [active, setActive] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const count = places?.length ?? 0;
  const collapsed = phone && !showAll && count > PHONE_COUNT;
  const shown = places ? (collapsed ? places.slice(0, PHONE_COUNT) : places) : null;

  return (
    <PanelCard aria-labelledby="places-title" aria-busy={places === null}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <FocusHeading id="places-title">{title}</FocusHeading>
          <p className="mt-2 text-muted [overflow-wrap:anywhere]">
            {places
              ? `${count} ${count === 1 ? 'place' : 'places'} within ${km(radius)} of ${origin.label}, nearest first.`
              : `Searching within ${km(radius)}…`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            role="group"
            aria-label="Search radius"
            className="inline-flex gap-0.5 rounded-pill border border-border bg-surface p-1"
          >
            {RADII.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={radius === r}
                onClick={() => {
                  if (r === radius) return;
                  setActive(null);
                  onRadius(r);
                }}
                className={cn(
                  'min-h-11 cursor-pointer whitespace-nowrap rounded-pill px-4 text-sm',
                  'motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-friendly',
                  radius === r
                    ? 'bg-surface-sunk font-semibold text-fg'
                    : 'font-medium text-muted hover:text-fg',
                )}
              >
                {km(r)}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={onOther}>
            Use a different place
          </Button>
        </div>
      </div>

      <div className={bodyGrid}>
        <div className="@2xl:order-2 @2xl:sticky @2xl:top-[88px]">
          {places ? (
            <Suspense fallback={<MapSkeleton />}>
              <PlacesMap
                places={places}
                origin={origin}
                active={active}
                onActive={setActive}
                visibleCount={collapsed ? PHONE_COUNT : undefined}
                radius={radius}
              />
            </Suspense>
          ) : (
            <MapSkeleton />
          )}
        </div>
        <div>
          {shown ? (
            <>
              <PlaceList id={listId} places={shown} active={active} onActive={setActive} />
              {phone && count > PHONE_COUNT && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-2"
                  aria-controls={listId}
                  onClick={() => setShowAll((v) => !v)}
                >
                  {showAll ? `Show nearest ${PHONE_COUNT}` : `Show all ${count}`}
                </Button>
              )}
            </>
          ) : (
            <ListSkeleton />
          )}
          <p className="mt-4 max-w-[65ch] text-xs text-muted">
            Place details come from OpenStreetMap and can be out of date, so check opening times
            before you head out. Your location is only used for this search.
          </p>
        </div>
      </div>
    </PanelCard>
  );
}

function Compact({ plural, note, onFind }: { plural: string; note: string; onFind: () => void }) {
  return (
    <PanelCard aria-labelledby="places-title" compact>
      <div className="flex flex-col items-start gap-3">
        <div>
          <h2 id="places-title" className={headingClasses}>
            {plural} <em>near you</em>
          </h2>
          <p className="mt-1 text-sm text-muted">{note}</p>
        </div>
        <Button onClick={onFind}>
          <LocateFixed aria-hidden="true" size={18} strokeWidth={1.75} />
          Find places near me
        </Button>
      </div>
    </PanelCard>
  );
}

export function PlacesPanel({ idea }: { idea: Pick<IdeaDTO, 'id' | 'placeType'> }) {
  if (idea.placeType === 'none') return null;
  return <ActivePanel ideaId={idea.id} placeType={idea.placeType} />;
}

function ActivePanel({
  ideaId,
  placeType,
}: {
  ideaId: string;
  placeType: Exclude<IdeaDTO['placeType'], 'none'>;
}) {
  const geo = useGeolocation();
  const [started, setStarted] = useState(false);
  const [typed, setTyped] = useState<Origin | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [radius, setRadius] = useState<number>(RADII[0]);
  // Set once the first results are in, so a radius change keeps the heading and the toggle on screen.
  const [settled, setSettled] = useState(false);
  const [slow, setSlow] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  // One 15 s timer from the moment a search starts, covering both the permission prompt (whose
  // browser timeout only starts once it is answered) and the request.
  const startTimer = () => {
    stopTimer();
    setSlow(false);
    timer.current = setTimeout(() => setSlow(true), SLOW_MS);
  };
  useEffect(() => stopTimer, []);

  const origin: Origin | null =
    typed ??
    (geo.status === 'located' && geo.coords ? { ...geo.coords, label: 'your location' } : null);

  type View = 'compact' | 'waiting' | 'form' | 'form-denied' | 'search';
  let view: View;
  if (formOpen) view = 'form';
  else if (typed) view = 'search';
  else if (!started) view = 'compact';
  else if (geo.status === 'denied') view = 'form-denied';
  else if (geo.status === 'unavailable') view = 'form';
  else if (origin) view = 'search';
  else view = 'waiting';

  const query = usePlaces(
    view === 'search' && origin ? { ideaId, lat: origin.lat, lng: origin.lng, radius } : null,
  );

  const plural = PLACE_TYPE_PLURALS[placeType];
  const lower = placeType === 'sushi' ? plural : plural.toLowerCase();
  const title = (
    <>
      {plural} <em>near you</em>
    </>
  );

  const find = () => {
    setStarted(true);
    setSettled(false);
    startTimer();
    geo.request();
  };
  const openForm = () => {
    stopTimer();
    setFormOpen(true);
  };

  switch (view) {
    case 'compact':
      return (
        <Compact
          plural={plural}
          note={`See ${lower} close by. Your location is used only for this search.`}
          onFind={find}
        />
      );
    case 'form':
    case 'form-denied':
      return (
        <LocationForm
          key={view}
          denied={view === 'form-denied'}
          onFound={(place, text) => {
            setTyped({ lat: place.lat, lng: place.lng, label: text });
            setFormOpen(false);
            setSettled(false);
            startTimer();
          }}
        />
      );
    case 'waiting':
      return <Waiting slow={slow} onTypeInstead={openForm} />;
    case 'search':
      break;
  }

  if (!origin) return null; // unreachable: 'search' always has an origin
  if (query.isError) {
    return (
      <MessagePanel
        icon={WifiOff}
        headingId="places-title"
        heading="We couldn't reach the map service"
        role="alert"
      >
        <p className="max-w-[52ch] text-muted">
          Try again in a minute. The rest of this idea still works.
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            startTimer();
            void query.refetch();
          }}
        >
          Try again
        </Button>
      </MessagePanel>
    );
  }
  if (query.data && query.data.length === 0) {
    return (
      <MessagePanel
        icon={SearchX}
        headingId="places-title"
        heading={`No ${lower} within ${km(radius)}`}
      >
        {radius < RADII[2] && (
          <p className="max-w-[52ch] text-muted">
            Widen the search and we&apos;ll check up to 10 km around you.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {radius < RADII[2] && (
            <Button
              onClick={() => {
                setSettled(false);
                startTimer();
                setRadius(RADII[2]);
              }}
            >
              Widen to 10 km
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={openForm}>
            Use a different place
          </Button>
        </div>
      </MessagePanel>
    );
  }
  if (!query.data && !settled) return <Waiting slow={slow} onTypeInstead={openForm} />;

  return (
    <Found
      title={title}
      origin={origin}
      radius={radius}
      places={query.data ?? null}
      onRadius={(r) => {
        setSettled(true);
        setRadius(r);
      }}
      onOther={openForm}
    />
  );
}
