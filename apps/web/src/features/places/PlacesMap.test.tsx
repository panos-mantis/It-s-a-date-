import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import L from 'leaflet';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceDTO } from '@itsadate/shared';
import PlacesMap from './PlacesMap';

const origin = { lat: 51.5, lng: -0.12 };
const places: PlaceDTO[] = Array.from({ length: 7 }, (_, i) => ({
  name: `Place ${i + 1}`,
  lat: 51.5 + i * 0.002,
  lng: -0.12 + i * 0.002,
  distanceM: 300 + i * 200,
}));

function markers(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('.leaflet-marker-icon'));
}

describe('PlacesMap', () => {
  it('renders one numbered marker per place, the you marker and the OSM attribution', () => {
    const { container } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    expect(markers(container)).toHaveLength(8);
    expect(screen.getByRole('figure', { name: 'Map of the places in the list' })).toBeVisible();
    expect(screen.getByText('You are here')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'OpenStreetMap' });
    expect(link).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
    const pins = markers(container).filter((m) => /^\d+$/.test(m.textContent ?? ''));
    expect(pins.map((m) => m.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(
      pins.every(
        (m) => m.querySelector('[aria-hidden="true"]') || m.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
  });

  it('raises the active marker', () => {
    const { container } = render(
      <PlacesMap places={places} origin={origin} active={2} onActive={() => {}} />,
    );
    const pins = markers(container).filter((m) => /^\d+$/.test(m.textContent ?? ''));
    expect(pins[2]!.querySelector('[data-active="true"]')).not.toBeNull();
    expect(pins[0]!.querySelector('[data-active="true"]')).toBeNull();
  });

  it('reports hovering a marker and leaving it', async () => {
    const onActive = vi.fn();
    const { container } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={onActive} />,
    );
    const pin = markers(container).find((m) => m.textContent === '3')!;
    await userEvent.hover(pin);
    expect(onActive).toHaveBeenLastCalledWith(2);
    await userEvent.unhover(pin);
    expect(onActive).toHaveBeenLastCalledWith(null);
  });

  it('fades the markers past visibleCount', () => {
    const { container } = render(
      <PlacesMap
        places={places}
        origin={origin}
        active={null}
        onActive={() => {}}
        visibleCount={5}
      />,
    );
    const pins = markers(container).filter((m) => /^\d+$/.test(m.textContent ?? ''));
    const faded = pins.filter((m) => m.querySelector('[data-faded="true"]'));
    expect(faded.map((m) => m.textContent)).toEqual(['6', '7']);
  });
});

describe('PlacesMap stability and controls', () => {
  it('keeps the DOM nodes of markers whose state did not change when the active pin moves', () => {
    const { container, rerender } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    const inner = () => markers(container).map((m) => m.firstElementChild);
    const before = inner();
    rerender(<PlacesMap places={places} origin={origin} active={2} onActive={() => {}} />);
    const after = inner();
    const changed = before.filter((node, i) => after[i] !== node);
    expect(changed).toHaveLength(1);
    expect(changed[0]!.textContent).toBe('3');
  });

  it('puts the zoom control top right, away from the legend', () => {
    const { container } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    expect(
      container.querySelector('.leaflet-top.leaflet-right .leaflet-control-zoom'),
    ).not.toBeNull();
    expect(container.querySelector('.leaflet-top.leaflet-left .leaflet-control-zoom')).toBeNull();
  });

  it('draws the search radius as a dashed ring only when given one, under the place pins', () => {
    const { container, rerender } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    expect(container.querySelector('.places-radius')).toBeNull();
    rerender(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} radius={3000} />,
    );
    const ring = container.querySelector('.places-radius');
    expect(ring).not.toBeNull();
    expect(ring?.getAttribute('stroke-dasharray')).toBe('6 6');
    expect(ring?.getAttribute('fill')).toBe('none');
    // Leaflet stacks a marker at its pixel y plus zIndexOffset; the you dot sits 1000 below.
    const offset = (m: HTMLElement) => {
      const y = Number.parseFloat(m.style.top); // jsdom has no 3D transforms, so Leaflet uses top
      return Number(m.style.zIndex) - y;
    };
    const all = markers(container);
    const you = all.find((m) => !/\d/.test(m.textContent ?? ''));
    expect(you && offset(you)).toBe(-1000);
    expect(all.filter((m) => m !== you).every((m) => offset(m) === 0)).toBe(true);
  });
});

describe('PlacesMap attribution', () => {
  it('shows only the OpenStreetMap credit, with no Leaflet prefix, in the bottom right', () => {
    const { container } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    expect(screen.queryByRole('link', { name: /leaflet/i })).toBeNull();
    const control = container.querySelector(
      '.leaflet-bottom.leaflet-right .leaflet-control-attribution',
    );
    expect(control).not.toBeNull();
    expect(control!.textContent).not.toMatch(/leaflet/i);
    expect(control!.textContent).toContain('OpenStreetMap contributors');
    expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/copyright',
    );
  });
});

describe('PlacesMap refitting', () => {
  it('refits when the places change, but not for an equal new array', () => {
    const fit = vi.spyOn(L.Map.prototype, 'fitBounds');
    const { rerender } = render(
      <PlacesMap places={places} origin={origin} active={null} onActive={() => {}} />,
    );
    fit.mockClear();

    rerender(
      <PlacesMap
        places={places.map((p) => ({ ...p }))}
        origin={origin}
        active={1}
        onActive={() => {}}
      />,
    );
    expect(fit).not.toHaveBeenCalled();

    const far = [...places, { name: 'Far', lat: 51.6, lng: -0.3, distanceM: 9000 }];
    rerender(<PlacesMap places={far} origin={origin} active={null} onActive={() => {}} />);
    expect(fit).toHaveBeenCalledTimes(1);
    const [bounds, options] = fit.mock.calls[0]!;
    expect((bounds as L.LatLngBounds).contains([51.6, -0.3])).toBe(true);
    expect(options).toMatchObject({ paddingTopLeft: [16, 56], paddingBottomRight: [56, 64] });
    fit.mockRestore();
  });
});
