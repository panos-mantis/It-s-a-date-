import { act, fireEvent, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../../test/axe';
import { placesStore } from '../../test/msw/places-handlers';
import { server } from '../../test/msw/server';
import { renderWithProviders } from '../../test/render';
import { PlacesPanel } from './PlacesPanel';

vi.mock('./PlacesMap', () => ({
  default: (props: { places: unknown[]; active: number | null; visibleCount?: number }) => (
    <div
      data-testid="map"
      data-active={props.active ?? 'none'}
      data-count={props.places.length}
      data-visible={props.visibleCount ?? 'all'}
    />
  ),
}));

type Position = { coords: { latitude: number; longitude: number } };
type Ok = (p: Position) => void;
type Fail = (e: { code: number }) => void;

const SF: Position = { coords: { latitude: 37.7485, longitude: -122.4184 } };

function stubGeolocation(impl: (ok: Ok, fail: Fail) => void = (ok) => ok(SF)) {
  const getCurrentPosition = vi.fn(impl);
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
  return getCurrentPosition;
}

function stubMatchMedia(phone: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: phone,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

const idea = { id: '66b000000000000000000001', placeType: 'viewpoint' as const };
const find = () => screen.getByRole('button', { name: 'Find places near me' });

let requests: URL[] = [];
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith('/places')) requests.push(url);
};

beforeEach(() => {
  requests = [];
  stubMatchMedia(false);
  server.events.on('request:start', record);
});

afterEach(() => {
  server.events.removeListener('request:start', record);
  Reflect.deleteProperty(navigator, 'geolocation');
  vi.useRealTimers();
});

describe('PlacesPanel', () => {
  it('renders nothing for an at-home idea', () => {
    const { container } = renderWithProviders(
      <PlacesPanel idea={{ ...idea, placeType: 'none' }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('starts as a compact card and does not ask for location', () => {
    const spy = stubGeolocation();
    renderWithProviders(<PlacesPanel idea={idea} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Viewpoints near you' })).toBeVisible();
    expect(
      screen.getByText('See viewpoints close by. Your location is used only for this search.'),
    ).toBeVisible();
    expect(find()).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
  });

  it('shows the nearest places first after "Find places near me"', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    const heading = await screen.findByRole('heading', { level: 2, name: 'Viewpoints near you' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('7 places within 3 km of your location, nearest first.')).toBeVisible();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(items[0]).toHaveTextContent('Bernal Heights Summit');
    expect(items[0]).toHaveTextContent('1.2 km');
    expect(items[6]).toHaveTextContent('Tank Hill');
    expect(items[6]).toHaveTextContent('2.9 km');
    expect(items[6]).not.toHaveTextContent('undefined');
    expect(within(items[6] as HTMLElement).queryByRole('link')).not.toBeInTheDocument();
    const link = within(items[0] as HTMLElement).getByRole('link', {
      name: 'sfrecpark.org (opens in a new tab)',
    });
    expect(link).toHaveAttribute('href', 'https://sfrecpark.org/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(await screen.findByTestId('map')).toHaveAttribute('data-count', '7');
    expect(screen.getByText(/Place details come from OpenStreetMap/)).toBeVisible();
    expect(screen.getByRole('group', { name: 'Search radius' })).toBeVisible();
  });

  it('refetches at 10 km with the same origin', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/within 3 km of your location/);
    await user.click(screen.getByRole('button', { name: '10 km' }));
    expect(
      await screen.findByText('7 places within 10 km of your location, nearest first.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: '10 km' })).toHaveAttribute('aria-pressed', 'true');
    const last = requests[requests.length - 1];
    expect(last?.searchParams.get('radius')).toBe('10000');
    expect(last?.searchParams.get('lat')).toBe(requests[0]?.searchParams.get('lat'));
    expect(last?.searchParams.get('lng')).toBe(requests[0]?.searchParams.get('lng'));
  });

  it('switching quickly shows only the latest radius', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/within 3 km of your location/);
    placesStore.mode = 'slow';
    await user.click(screen.getByRole('button', { name: '5 km' }));
    placesStore.mode = 'ok';
    await user.click(screen.getByRole('button', { name: '10 km' }));
    expect(
      await screen.findByText('7 places within 10 km of your location, nearest first.'),
    ).toBeVisible();
    expect(screen.queryByText(/within 5 km/)).not.toBeInTheDocument();
    expect(requests.some((u) => u.searchParams.get('radius') === '10000')).toBe(true);
  });

  it('says so after 15 seconds and offers a typed search', () => {
    vi.useFakeTimers();
    stubGeolocation(() => undefined); // the permission prompt is never answered
    renderWithProviders(<PlacesPanel idea={idea} />);
    fireEvent.click(find());
    expect(
      within(screen.getByRole('region', { name: 'Places near you' })).getByRole('status'),
    ).toHaveTextContent('Finding places near you…');
    expect(
      screen.queryByRole('button', { name: 'Search by city or postcode' }),
    ).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(
      within(screen.getByRole('region', { name: 'Places near you' })).getByRole('status'),
    ).toHaveTextContent('This is taking longer than usual.');
    fireEvent.click(screen.getByRole('button', { name: 'Search by city or postcode' }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Search by city or postcode' }),
    ).toHaveFocus();
    expect(screen.getByLabelText('City or postcode')).toBeVisible();
    expect(screen.queryByText("We can't see your location")).not.toBeInTheDocument();
  });

  it('also offers the typed search when the places request is slow', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    placesStore.mode = 'slow';
    stubGeolocation();
    renderWithProviders(<PlacesPanel idea={idea} />);
    fireEvent.click(find());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(
      within(screen.getByRole('region', { name: 'Places near you' })).getByRole('status'),
    ).toHaveTextContent('This is taking longer than usual.');
    expect(screen.getByRole('button', { name: 'Search by city or postcode' })).toBeVisible();
  });

  it('opens the form with the denial copy when location is denied', async () => {
    stubGeolocation((_ok, fail) => fail({ code: 1 }));
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    const heading = await screen.findByRole('heading', {
      level: 2,
      name: "We can't see your location",
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(
        "Location is blocked for this site in your browser, so we can't search around you. Type a city or postcode and we'll look there instead.",
      ),
    ).toBeVisible();
    expect(screen.getByLabelText('City or postcode')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Search' })).toBeVisible();
    expect(
      screen.getByText("To use your location next time, allow it in your browser's site settings."),
    ).toBeVisible();
  });

  it.each([
    ['a position error', () => stubGeolocation((_ok, fail) => fail({ code: 2 }))],
    ['no geolocation support', () => undefined],
  ])('opens the form on %s', async (_name, setup) => {
    setup();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Search by city or postcode' }),
    ).toBeVisible();
    expect(screen.getByLabelText('City or postcode')).toBeVisible();
  });

  it('searches around a typed city or postcode', async () => {
    stubGeolocation((_ok, fail) => fail({ code: 1 }));
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await user.type(await screen.findByLabelText('City or postcode'), '94110');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('7 places within 3 km of 94110, nearest first.')).toBeVisible();
    expect(requests.at(-1)?.searchParams.get('lat')).toBe('37.7485');
  });

  it('keeps the text and the focus when nothing matches', async () => {
    placesStore.geocodeMiss = true;
    stubGeolocation((_ok, fail) => fail({ code: 1 }));
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    const field = await screen.findByLabelText('City or postcode');
    await user.type(field, 'Oaklnd');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(
      await screen.findByText(`We couldn't find "Oaklnd". Check the spelling or try a postcode.`),
    ).toBeVisible();
    expect(field).toHaveValue('Oaklnd');
    expect(field).toHaveFocus();
  });

  it('"Use a different place" opens the plain form', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/within 3 km/);
    await user.click(screen.getByRole('button', { name: 'Use a different place' }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Search by city or postcode' }),
    ).toHaveFocus();
    expect(screen.queryByText("We can't see your location")).not.toBeInTheDocument();
  });

  it('says so when nothing is nearby, and widens to 10 km', async () => {
    placesStore.mode = 'empty';
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    const heading = await screen.findByRole('heading', {
      level: 2,
      name: 'No viewpoints within 3 km',
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText("Widen the search and we'll check up to 10 km around you."),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Widen to 10 km' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No viewpoints within 10 km' }),
    ).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Widen to 10 km' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use a different place' })).toBeVisible();
    expect(screen.queryByText(/Widen the search/)).not.toBeInTheDocument();
    expect(requests.at(-1)?.searchParams.get('radius')).toBe('10000');
  });

  it('keeps Sushi capitalised in sentences', async () => {
    placesStore.mode = 'empty';
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={{ ...idea, placeType: 'sushi' }} />);
    await user.click(find());
    expect(await screen.findByRole('heading', { name: 'No Sushi within 3 km' })).toBeVisible();
  });

  it('shows an alert when the map service fails, and retries the same search', async () => {
    placesStore.mode = 'error';
    const geo = stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    const alert = await screen.findByRole('alert', { name: "We couldn't reach the map service" });
    expect(alert).toHaveTextContent("We couldn't reach the map service");
    expect(alert).toHaveTextContent('Try again in a minute. The rest of this idea still works.');
    expect(
      screen.getByRole('heading', { name: "We couldn't reach the map service" }),
    ).toHaveFocus();
    placesStore.mode = 'ok';
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/7 places within 3 km/)).toBeVisible();
    expect(requests).toHaveLength(2);
    expect(requests[1]?.search).toBe(requests[0]?.search);
    expect(geo).toHaveBeenCalledTimes(1);
  });

  it('shows the same alert for a 429 and a network error', async () => {
    server.use(
      http.get('*/api/v1/places', () =>
        HttpResponse.json(
          { error: { code: 'RATE_LIMITED', message: 'Too many searches. Try again in a minute.' } },
          { status: 429 },
        ),
      ),
    );
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    expect(
      await screen.findByRole('alert', { name: "We couldn't reach the map service" }),
    ).toHaveTextContent("We couldn't reach the map service");
    server.use(http.get('*/api/v1/places', () => HttpResponse.error()));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('alert', { name: "We couldn't reach the map service" }),
    ).toHaveTextContent("We couldn't reach the map service");
  });

  it('shows the nearest 5 on a phone, then all with "Show nearest 5" to go back', async () => {
    stubMatchMedia(true);
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/7 places within/);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'Show all 7' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
    expect(screen.queryByRole('button', { name: 'Show all 7' })).not.toBeInTheDocument();
    const back = screen.getByRole('button', { name: 'Show nearest 5' });
    expect(back).not.toHaveAttribute('aria-expanded');
    await user.click(back);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Show all 7' })).toBeVisible();
  });

  it('fades map pins past the nearest 5 on a phone until the list is expanded', async () => {
    stubMatchMedia(true);
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/7 places within/);
    expect(screen.getByTestId('map')).toHaveAttribute('data-count', '7');
    expect(screen.getByTestId('map')).toHaveAttribute('data-visible', '5');
    await user.click(screen.getByRole('button', { name: 'Show all 7' }));
    expect(screen.getByTestId('map')).toHaveAttribute('data-visible', 'all');
  });

  it('has no "Show all" button on desktop', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/7 places within/);
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
  });

  it('lights the hovered or focused row and clears it on leave', async () => {
    stubGeolocation();
    const { user } = renderWithProviders(<PlacesPanel idea={idea} />);
    await user.click(find());
    await screen.findByText(/7 places within/);
    const map = await screen.findByTestId('map');
    const items = screen.getAllByRole('listitem');
    expect(map).toHaveAttribute('data-active', 'none');
    await user.hover(items[2] as HTMLElement);
    expect(map).toHaveAttribute('data-active', '2');
    await user.unhover(items[2] as HTMLElement);
    expect(map).toHaveAttribute('data-active', 'none');
    const link = within(items[4] as HTMLElement).getByRole('link');
    act(() => link.focus());
    expect(map).toHaveAttribute('data-active', '4');
    act(() => link.blur());
    expect(map).toHaveAttribute('data-active', 'none');
  });

  describe('axe', () => {
    it('compact', async () => {
      const { container } = renderWithProviders(<PlacesPanel idea={idea} />);
      await expectNoAxeViolations(container);
    });

    it('found', async () => {
      stubGeolocation();
      const { container, user } = renderWithProviders(<PlacesPanel idea={idea} />);
      await user.click(find());
      await screen.findByText(/7 places within/);
      await expectNoAxeViolations(container);
    });

    it('denied', async () => {
      stubGeolocation((_ok, fail) => fail({ code: 1 }));
      const { container, user } = renderWithProviders(<PlacesPanel idea={idea} />);
      await user.click(find());
      await screen.findByText("We can't see your location");
      await expectNoAxeViolations(container);
    });

    it('empty', async () => {
      placesStore.mode = 'empty';
      stubGeolocation();
      const { container, user } = renderWithProviders(<PlacesPanel idea={idea} />);
      await user.click(find());
      await screen.findByText('No viewpoints within 3 km');
      await expectNoAxeViolations(container);
    });

    it('error', async () => {
      placesStore.mode = 'error';
      stubGeolocation();
      const { container, user } = renderWithProviders(<PlacesPanel idea={idea} />);
      await user.click(find());
      await screen.findByRole('alert', { name: "We couldn't reach the map service" });
      await expectNoAxeViolations(container);
    });
  });
});
