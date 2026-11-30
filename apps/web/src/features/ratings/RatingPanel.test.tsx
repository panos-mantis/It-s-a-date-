import { defaultScheduler, notifyManager, type QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StarRating } from '../../components/ui';
import { createQueryClient } from '../../lib/query-client';
import { expectNoAxeViolations } from '../../test/axe';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { engagementStore } from '../../test/msw/engagement-handlers';
import { authStore } from '../../test/msw/handlers';
import { server } from '../../test/msw/server';
import { renderWithProviders } from '../../test/render';
import { useIdea } from '../ideas/api';
import { RatingPanel } from './RatingPanel';

const unrated = ideaFixtures.find((i) => i.title === 'Bookshop and coffee afternoon')!;
const rated = ideaFixtures.find((i) => i.title === 'Golden-hour viewpoint drive')!;

function loginAsMaya() {
  authStore.addUser({ name: 'Maya Chen', email: 'maya.chen@example.com', password: 'secret123' });
  authStore.loginAs('maya.chen@example.com');
}

// The panel reads its idea from the cache, as the page does.
function Harness({ id }: { id: string }) {
  const { data } = useIdea(id);
  return data ? (
    <>
      <StarRating value={data.ratingAvg} count={data.ratingCount} format="detail" />
      <RatingPanel idea={data} />
    </>
  ) : null;
}

function renderPanel(id: string, queryClient?: QueryClient) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[`/ideas/${id}?x=1#top`]}>
      <Harness id={id} />
    </MemoryRouter>,
    { queryClient },
  );
}

afterEach(() => {
  server.events.removeAllListeners();
});

describe('RatingPanel', () => {
  it('unrated: legend "Rate this idea" and "Pick a star to rate it."', async () => {
    loginAsMaya();
    const { container } = renderPanel(unrated.id);
    const group = await screen.findByRole('group', { name: 'Rate this idea' });
    expect(group).toHaveAccessibleDescription('Pick a star to rate it.');
    expect(screen.queryByRole('button', { name: 'Remove rating' })).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('picking 4 shows "Saving your rating…", then "Rating saved"', async () => {
    loginAsMaya();
    const { user, container } = renderPanel(unrated.id);
    await screen.findByRole('group', { name: 'Rate this idea' });
    // Hold the answer back so the pending state can be seen.
    const count = unrated.ratingCount + 1;
    const avg = Math.round(((unrated.ratingAvg * unrated.ratingCount + 4) / count) * 10) / 10;
    server.use(
      http.put('*/api/v1/ideas/:id/rating', async () => {
        await delay(150);
        return HttpResponse.json({
          ...unrated,
          myRating: 4,
          ratingCount: count,
          ratingAvg: avg,
        });
      }),
    );
    await user.click(screen.getByLabelText('4 stars'));
    expect(screen.getByLabelText('4 stars')).toBeChecked();
    expect(await screen.findByText('Saving your rating…')).toBeInTheDocument();
    expect(await screen.findByText('Rating saved')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Your rating' })).toBeInTheDocument();
    expect(container).toHaveTextContent('You gave it 4 out of 5. Pick a star to change it.');
    expect(container).toHaveTextContent(`${avg.toFixed(1)} · ${count} ratings`);
    expect(screen.getByLabelText('4 stars')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Remove rating' })).toHaveClass('!px-0');
    await expectNoAxeViolations(container);
  });

  it('announces each outcome once, through the toast', async () => {
    loginAsMaya();
    const { user } = renderPanel(unrated.id);
    await screen.findByRole('group', { name: 'Rate this idea' });
    const announced = () =>
      [...screen.queryAllByRole('status'), ...screen.queryAllByRole('alert')]
        .map((el) => el.textContent ?? '')
        .filter((text) => /Rating saved|Rating removed|You gave it|Pick a star to rate/.test(text));

    await user.click(screen.getByLabelText('4 stars'));
    await screen.findByText('Rating saved');
    expect(announced()).toEqual(['Rating saved']);

    await user.click(screen.getByRole('button', { name: 'Remove rating' }));
    await screen.findByText('Rating removed');
    expect(announced()).toHaveLength(1);
    expect(announced()[0]).toMatch(/^Rating saved.*Rating removed$/);
  });

  it('arrowing 1 to 5 sends no request, then Enter sends one PUT with 5', async () => {
    loginAsMaya();
    const { user } = renderPanel(unrated.id);
    await screen.findByRole('group', { name: 'Rate this idea' });
    const bodies: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT')
        void request
          .clone()
          .json()
          .then((b) => bodies.push(b));
    });
    screen.getByLabelText('1 star').focus();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(bodies).toHaveLength(0);
    await user.keyboard('{Enter}');
    await screen.findByText('Rating saved');
    expect(bodies).toEqual([{ value: 5 }]);
    expect(screen.getByLabelText('5 stars')).toBeChecked();
  });

  it('a failure restores the old value', async () => {
    loginAsMaya();
    const { user } = renderPanel(rated.id);
    await screen.findByRole('group', { name: 'Your rating' });
    expect(screen.getByLabelText('4 stars')).toBeChecked();
    engagementStore.failNext(500);
    await user.click(screen.getByLabelText('2 stars'));
    expect(await screen.findByText("We couldn't save your rating. Try again.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('4 stars')).toBeChecked());
  });

  it('a 404 shows the error toast and the old value', async () => {
    loginAsMaya();
    const { user } = renderPanel(rated.id);
    await screen.findByRole('group', { name: 'Your rating' });
    engagementStore.failNext(404);
    await user.click(screen.getByLabelText('2 stars'));
    expect(await screen.findByText("We couldn't save your rating. Try again.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('4 stars')).toBeChecked());
  });

  it('a failure that lands before the pending state renders still restores the old value', async () => {
    // On a slow machine the request can fail before React renders `busy: true`. Holding back
    // TanStack's notifications does that on purpose: the mutate callbacks (the toast) still run
    // at once, but the panel only ever sees the settled state.
    loginAsMaya();
    const { user, queryClient } = renderPanel(rated.id);
    await screen.findByRole('group', { name: 'Your rating' });
    expect(screen.getByLabelText('4 stars')).toBeChecked();
    engagementStore.failNext(500);
    const held: Array<() => void> = [];
    notifyManager.setScheduler((callback) => {
      held.push(callback);
    });
    try {
      await user.click(screen.getByLabelText('2 stars'));
      await vi.waitUntil(() =>
        queryClient
          .getMutationCache()
          .getAll()
          .some((m) => m.state.status === 'error'),
      );
      expect(screen.getByRole('group')).not.toHaveAttribute('aria-busy');
    } finally {
      notifyManager.setScheduler(defaultScheduler);
      act(() => held.splice(0).forEach((callback) => callback()));
    }
    expect(await screen.findByText("We couldn't save your rating. Try again.")).toBeInTheDocument();
    expect(screen.getByLabelText('4 stars')).toBeChecked();
  });

  it('a 401 shows the error toast, then the logged-out state', async () => {
    loginAsMaya();
    const { user } = renderPanel(rated.id, createQueryClient());
    await screen.findByRole('group', { name: 'Your rating' });
    engagementStore.failNext(401);
    await user.click(screen.getByLabelText('2 stars'));
    expect(await screen.findByText("We couldn't save your rating. Try again.")).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Log in to rate' })).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('Enter on Remove rating clears it', async () => {
    loginAsMaya();
    const { user } = renderPanel(rated.id);
    await screen.findByRole('group', { name: 'Your rating' });
    screen.getByRole('button', { name: 'Remove rating' }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Rating removed')).toBeInTheDocument();
  });

  it('Remove rating clears it', async () => {
    loginAsMaya();
    const { user, container } = renderPanel(rated.id);
    await screen.findByRole('group', { name: 'Your rating' });
    await user.click(screen.getByRole('button', { name: 'Remove rating' }));
    expect(await screen.findByText('Rating removed')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remove rating' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('group', { name: 'Rate this idea' })).toBeInTheDocument();
    expect(screen.getByLabelText('1 star')).toHaveFocus();
    await expectNoAxeViolations(container);
  });

  it('logged out shows "Log in to rate"', async () => {
    const { container } = renderPanel(rated.id);
    const link = await screen.findByRole('link', { name: 'Log in to rate' });
    expect(link).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/ideas/${rated.id}?x=1#top`)}&reason=rate`,
    );
    expect(screen.getByText("Rate it once you've tried it.")).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
