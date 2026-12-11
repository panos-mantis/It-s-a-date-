import type { IdeaDTO } from '@itsadate/shared';
import { defaultScheduler, notifyManager, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../lib/query-client';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { mayaId } from '../../test/fixtures/users';
import { engagementStore } from '../../test/msw/engagement-handlers';
import { authStore } from '../../test/msw/handlers';
import { ideaStore } from '../../test/msw/ideas-handlers';
import { server } from '../../test/msw/server';
import { renderWithProviders } from '../../test/render';
import { useIdea } from '../ideas/api';
import { SaveButton } from './SaveButton';

const golden = ideaFixtures.find((i) => i.title === 'Golden-hour viewpoint drive')!;

function loginAsMaya() {
  authStore.addUser({ name: 'Maya Chen', email: 'maya.chen@example.com', password: 'secret123' });
  authStore.loginAs('maya.chen@example.com');
  // The fixture has Maya's save on Golden-hour; start with it unsaved (276 saves).
  ideaStore.set(ideaFixtures.map((i) => (i.id === golden.id ? { ...i, saved: false } : i)));
  engagementStore.seedSaves(
    mayaId,
    ideaFixtures.filter((i) => i.saved && i.id !== golden.id).map((i) => i.id),
  );
}

// The button reads its idea from the cache, as the pages do.
function Harness({ variant = 'round' }: { variant?: 'round' | 'pill' }) {
  const { data } = useIdea(golden.id);
  return data ? <SaveButton idea={data} variant={variant} /> : null;
}

function renderButton(variant: 'round' | 'pill' = 'round', queryClient?: QueryClient) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[`/ideas/${golden.id}?x=1#top`]}>
      <Harness variant={variant} />
    </MemoryRouter>,
    { queryClient },
  );
}

describe('SaveButton', () => {
  it('logged in, a click saves', async () => {
    loginAsMaya();
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(await screen.findByText("Saved. You'll find it on your profile.")).toBeInTheDocument();
  });

  it('a second click unsaves', async () => {
    loginAsMaya();
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    await screen.findByText("Saved. You'll find it on your profile.");
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(await screen.findByText('Removed from your saved ideas.')).toBeInTheDocument();
  });

  it('a failure rolls back', async () => {
    loginAsMaya();
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    engagementStore.failNext(500);
    await user.click(button);
    expect(await screen.findByText("We couldn't save that. Try again.")).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('a 404 rolls back and shows the error toast', async () => {
    loginAsMaya();
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    engagementStore.failNext(404);
    await user.click(button);
    expect(await screen.findByText("We couldn't save that. Try again.")).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('a 401 rolls back, shows the error toast and turns the heart into a login link', async () => {
    loginAsMaya();
    const { user } = renderButton('round', createQueryClient());
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    engagementStore.failNext(401);
    await user.click(button);
    expect(await screen.findByText("We couldn't save that. Try again.")).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: `Log in to save ${golden.title}` });
    expect(link).toHaveAttribute('href', expect.stringContaining('reason=save'));
    expect(screen.queryByRole('button', { name: `Save ${golden.title}` })).not.toBeInTheDocument();
  });

  it('a quick double click sends one request', async () => {
    loginAsMaya();
    let calls = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
      http.delete('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
    );
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    await user.dblClick(button);
    await screen.findByText("Saved. You'll find it on your profile.");
    expect(calls).toBe(1);
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('two clicks before React re-renders still send one request', async () => {
    // A slow machine can deliver both clicks of a double click before the first one's pending
    // state renders. One act() holds back every render until both clicks are in.
    loginAsMaya();
    let calls = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
      http.delete('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
    );
    renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await screen.findByText("Saved. You'll find it on your profile.");
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    // Give a second request, had one been sent, time to land and toast.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toBe(1);
    expect(screen.getAllByText("Saved. You'll find it on your profile.")).toHaveLength(1);
  });

  it('a click reads the saved state from the cache, not a stale idea prop', async () => {
    // The CI race, made certain: the button re-renders after the save settles, but its parent
    // still passes the idea from before the save.
    loginAsMaya();
    let puts = 0;
    let deletes = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        puts += 1;
      }),
      http.delete('*/api/v1/ideas/:id/save', () => {
        deletes += 1;
      }),
    );
    function StaleParent() {
      const { data } = useIdea(golden.id);
      const [first, setFirst] = useState<IdeaDTO>();
      const [, setTick] = useState(0);
      if (data && !first) setFirst(data);
      return first ? (
        <>
          <SaveButton idea={first} variant="round" />
          <button type="button" onClick={() => setTick((t) => t + 1)}>
            Re-render
          </button>
        </>
      ) : null;
    }
    const { queryClient } = renderWithProviders(
      <MemoryRouter>
        <StaleParent />
      </MemoryRouter>,
    );
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    fireEvent.click(button);
    await screen.findByText("Saved. You'll find it on your profile.");
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    fireEvent.click(screen.getByRole('button', { name: 'Re-render' }));
    expect(button).toHaveAttribute('aria-pressed', 'false'); // the stale prop
    fireEvent.click(button);
    await screen.findByText('Removed from your saved ideas.');
    expect(puts).toBe(1);
    expect(deletes).toBe(1);
  });

  it('the second click of a double click is ignored even after the first has settled', async () => {
    loginAsMaya();
    let calls = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
      http.delete('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
    );
    const { queryClient } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    fireEvent.click(button, { detail: 1 });
    await screen.findByText("Saved. You'll find it on your profile.");
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    fireEvent.click(button, { detail: 2 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toBe(1);
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('a click after a save settles but before the re-render does not save again', async () => {
    // CI race: the request settles before React re-renders the button, so the rendered heart
    // still says `saved: false`. Hold TanStack's notifications to force it. The click acts on
    // the real state (saved), so it un-saves; it never sends a second save.
    loginAsMaya();
    let puts = 0;
    let deletes = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        puts += 1;
      }),
      http.delete('*/api/v1/ideas/:id/save', () => {
        deletes += 1;
      }),
    );
    renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    const held: Array<() => void> = [];
    notifyManager.setScheduler((callback) => {
      held.push(callback);
    });
    try {
      act(() => {
        fireEvent.click(button);
      });
      await screen.findByText("Saved. You'll find it on your profile.");
      expect(button).toHaveAttribute('aria-pressed', 'false'); // still the stale render
      act(() => {
        fireEvent.click(button);
      });
      await waitFor(() => expect(deletes).toBe(1));
      expect(puts).toBe(1);
    } finally {
      notifyManager.setScheduler(defaultScheduler);
      act(() => held.splice(0).forEach((callback) => callback()));
    }
  });

  it('after a save settles, the next click goes through', async () => {
    loginAsMaya();
    const { user } = renderButton();
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    act(() => {
      fireEvent.click(button);
    });
    await screen.findByText("Saved. You'll find it on your profile.");
    await user.click(button);
    expect(await screen.findByText('Removed from your saved ideas.')).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('a save still in flight for one idea does not block the button once it shows another', async () => {
    // Back/forward can keep the button mounted with a new idea; its mutation key changes, so the
    // old request's onSettled never reaches this button.
    loginAsMaya();
    const other = ideaFixtures.find((i) => !i.saved && i.id !== golden.id)!;
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let otherCalls = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', async ({ params }) => {
        if (params.id === golden.id) await held;
        else otherCalls += 1;
      }),
    );
    function Switcher() {
      const [id, setId] = useState(golden.id);
      const { data } = useIdea(id);
      // Both ideas cached, as after visiting both: switching keeps the button mounted.
      const cachedOther = useIdea(other.id);
      return (
        <>
          <button type="button" disabled={!cachedOther.data} onClick={() => setId(other.id)}>
            Show other
          </button>
          {data && <SaveButton idea={data} variant="round" />}
        </>
      );
    }
    const { user } = renderWithProviders(
      <MemoryRouter>
        <Switcher />
      </MemoryRouter>,
    );
    try {
      await user.click(await screen.findByRole('button', { name: `Save ${golden.title}` }));
      const show = screen.getByRole('button', { name: 'Show other' });
      await waitFor(() => expect(show).toBeEnabled());
      await user.click(show);
      await user.click(await screen.findByRole('button', { name: `Save ${other.title}` }));
      expect(await screen.findByText("Saved. You'll find it on your profile.")).toBeInTheDocument();
      expect(otherCalls).toBe(1);
    } finally {
      release();
    }
  });

  it('logged out it is a link', async () => {
    renderButton();
    const link = await screen.findByRole('link', { name: `Log in to save ${golden.title}` });
    expect(link).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/ideas/${golden.id}?x=1#top`)}&reason=save`,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('logged out the link shows an empty heart, even for an idea the cache says is saved', async () => {
    const saved = ideaFixtures.find((i) => i.saved)!;
    renderWithProviders(
      <MemoryRouter>
        <SaveButton idea={saved} variant="round" />
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: `Log in to save ${saved.title}` });
    expect(link.querySelector('svg')).not.toHaveClass('fill-accent-ink');
  });

  it('a saved heart fills with accent-ink, not coral', async () => {
    loginAsMaya();
    const saved = ideaFixtures.find((i) => i.saved)!;
    renderWithProviders(
      <MemoryRouter>
        <SaveButton idea={saved} variant="pill" />
      </MemoryRouter>,
    );
    const button = await screen.findByRole('button', { name: `Save ${saved.title}` });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    const icon = button.querySelector('svg');
    expect(icon).toHaveClass('fill-accent-ink', 'text-accent-ink');
    expect(icon).not.toHaveClass('fill-accent');
  });

  it('is named "Save <title>" without "Saved"', async () => {
    loginAsMaya();
    const saved = ideaFixtures.find((i) => i.saved)!;
    renderWithProviders(
      <MemoryRouter>
        <SaveButton idea={saved} variant="round" />
      </MemoryRouter>,
    );
    const button = await screen.findByRole('button', { name: `Save ${saved.title}` });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button.getAttribute('aria-label') ?? button.textContent).not.toMatch(/saved/i);
  });

  it('the pill shows the count and describes it for screen readers', async () => {
    loginAsMaya();
    renderButton('pill');
    const button = await screen.findByRole('button', { name: `Save ${golden.title}` });
    expect(button).toHaveTextContent(String(golden.saveCount));
    expect(button).toHaveAccessibleDescription(`${golden.saveCount} people saved it`);
  });

  it('with onToggle it calls it and makes no request or toast', async () => {
    loginAsMaya();
    let calls = 0;
    server.use(
      http.put('*/api/v1/ideas/:id/save', () => {
        calls += 1;
      }),
    );
    const onToggle = vi.fn();
    const { user } = renderWithProviders(
      <MemoryRouter>
        <SaveButton idea={{ ...golden, saved: false }} variant="round" onToggle={onToggle} />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: `Save ${golden.title}` }));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(calls).toBe(0);
    expect(screen.queryByText(/Saved\./)).not.toBeInTheDocument();
  });
});
