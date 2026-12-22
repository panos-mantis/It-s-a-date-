import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import {
  AttributionControl,
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  ZoomControl,
} from 'react-leaflet';
import type { PlaceDTO } from '@itsadate/shared';
import 'leaflet/dist/leaflet.css';
import './PlacesMap.css';

export interface PlacesMapProps {
  places: PlaceDTO[];
  origin: { lat: number; lng: number };
  /** Index of the lit place (hovered or focused in the list), or null. */
  active: number | null;
  onActive: (i: number | null) => void;
  /** Markers at an index at or past this fade out (the phone list shows only the nearest few). */
  visibleCount?: number;
  /** The search radius in metres, drawn as a dashed ring around the origin. */
  radius?: number;
}

/** Room for the legend (top left), the zoom control (top right), the scale and the attribution. */
const FIT_OPTIONS: L.FitBoundsOptions = {
  paddingTopLeft: [16, 56],
  paddingBottomRight: [56, 64],
};

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const youIcon = L.divIcon({
  className: '',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
  html: '<span aria-hidden="true" class="block size-3.5 rounded-pill bg-accent-ink ring-2 ring-surface outline outline-2 outline-accent-ink"></span>',
});

const iconCache = new Map<string, L.DivIcon>();

/** One icon per state, so an unchanged marker keeps its DOM node when another pin is hovered. */
function pinIcon(n: number, active: boolean, faded: boolean) {
  const key = `${n}|${active}|${faded}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const classes = [
    'grid size-6 place-items-center rounded-pill bg-fg text-xs font-semibold leading-none text-surface',
    'motion-safe:transition-opacity',
    active ? 'ring-2 ring-surface outline outline-2 outline-fg' : 'ring-2 ring-surface',
    faded ? 'opacity-40' : '',
  ].join(' ');
  const icon = L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<span aria-hidden="true" class="${classes}" ${active ? 'data-active="true"' : ''} ${faded ? 'data-faded="true"' : ''}>${n}</span>`,
  });
  iconCache.set(key, icon);
  return icon;
}

/** MapContainer reads `bounds` only on creation, so refit when the bounds change by value. */
function FitToBounds({ bounds, animate }: { bounds: L.LatLngBounds; animate: boolean }) {
  const map = useMap();
  const key = bounds.toBBoxString();
  const fitted = useRef(key);
  useEffect(() => {
    if (fitted.current === key) return;
    fitted.current = key;
    map.fitBounds(bounds, { ...FIT_OPTIONS, animate });
  }, [map, bounds, key, animate]);
  return null;
}

/** Leaflet's metric scale bar. Skipped on a map with no size (it would compute NaN). */
function Scale() {
  const map = useMap();
  useEffect(() => {
    if (map.getSize().x === 0) return;
    const control = L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
    return () => {
      control.remove();
    };
  }, [map]);
  return null;
}

export default function PlacesMap({
  places,
  origin,
  active,
  onActive,
  visibleCount = Infinity,
  radius,
}: PlacesMapProps) {
  const bounds = useMemo(
    () =>
      L.latLngBounds([
        [origin.lat, origin.lng],
        ...places.map((p): [number, number] => [p.lat, p.lng]),
      ]),
    [places, origin.lat, origin.lng],
  );
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <figure
      aria-label="Map of the places in the list"
      className="relative m-0 aspect-[4/3] overflow-hidden rounded-lg border border-border bg-surface-sunk"
    >
      <MapContainer
        bounds={bounds}
        boundsOptions={FIT_OPTIONS}
        // Quarter steps, so the fit doesn't lose a whole zoom level to the control padding.
        zoomSnap={0.25}
        scrollWheelZoom={false}
        zoomControl={false}
        attributionControl={false}
        zoomAnimation={!reduceMotion}
        fadeAnimation={!reduceMotion}
        markerZoomAnimation={!reduceMotion}
        className="absolute inset-0 size-full bg-surface-sunk"
      >
        <ZoomControl position="topright" />
        <AttributionControl position="bottomright" prefix={false} />
        <Scale />
        <FitToBounds bounds={bounds} animate={!reduceMotion} />
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
        {radius !== undefined && (
          <Circle
            center={[origin.lat, origin.lng]}
            radius={radius}
            interactive={false}
            // Leaflet options, not pathOptions: setStyle never applies a className.
            className="places-radius"
            fill={false}
            weight={1.5}
            dashArray="6 6"
          />
        )}
        {/* Below the place pins, so the nearest pin's number is never covered. */}
        <Marker
          position={[origin.lat, origin.lng]}
          icon={youIcon}
          interactive={false}
          keyboard={false}
          zIndexOffset={-1000}
        />
        {places.map((place, i) => (
          <Marker
            key={`${i}-${place.name}-${place.lat}-${place.lng}`}
            position={[place.lat, place.lng]}
            icon={pinIcon(i + 1, active === i, i >= visibleCount)}
            zIndexOffset={active === i ? 1000 : 0}
            keyboard={false}
            eventHandlers={{
              mouseover: () => onActive(i),
              mouseout: () => onActive(null),
            }}
          />
        ))}
      </MapContainer>
      <span className="pointer-events-none absolute left-3 top-3 z-[1000] inline-flex items-center gap-2 rounded-pill bg-overlay px-3 py-1 text-xs font-semibold shadow-raised">
        <span
          aria-hidden="true"
          className="size-3 rounded-pill bg-accent-ink ring-2 ring-surface outline outline-2 outline-accent-ink"
        />
        You are here
      </span>
    </figure>
  );
}
