import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});
