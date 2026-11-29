import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../../test/axe';
import { ideaFixtures } from '../../test/fixtures/ideas';
import { authStore } from '../../test/msw/handlers';
import { mayaId } from '../../test/fixtures/users';
import { engagementStore } from '../../test/msw/engagement-handlers';
import { ideaStore } from '../../test/msw/ideas-handlers';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

function login(name = 'Maya Chen', email = 'maya.chen@example.com') {
  authStore.addUser({ name, email, password: 'password1' });
  authStore.loginAs(email);
}

function cardOf(title: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 3, name: title });
  return heading.closest('article') as HTMLElement;
}

const mayaApproved = ideaFixtures.find(
  (i) => i.creator.name === 'Maya Chen' && i.status === 'approved',
)!;

describe('Profile', () => {
  beforeEach(() => login());

  it('lists my ideas with the three statuses; only approved links', async () => {
    renderApp('/profile');
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya Chen' })).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, el) => el?.tagName === 'P' && el.textContent === 'maya.chen@example.com',
      ),
    ).toBeInTheDocument();
    await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' });
    expect(screen.getByRole('heading', { level: 2, name: /Your ideas/ })).toBeInTheDocument();

    const pending = cardOf('Sunday pastry walk');
    expect(within(pending).getByText('Pending review')).toBeInTheDocument();
    expect(within(pending).getByText('Waiting for review')).toBeInTheDocument();
    expect(within(pending).queryByRole('link')).not.toBeInTheDocument();
    expect(within(pending).getByText('Food')).toBeInTheDocument();
    expect(within(pending).getByText('Adventure')).toBeInTheDocument();

    const rejected = cardOf('Sushi boat eating contest');
    expect(within(rejected).getByText('Not approved')).toBeInTheDocument();
    expect(within(rejected).getByText('Not approved this time')).toBeInTheDocument();
    expect(within(rejected).queryByRole('link', { name: 'Sushi boat eating contest' })).toBeNull();
    expect(
      within(rejected).getByRole('link', {
        name: 'Share it again with changes',
        description: 'Sushi boat eating contest',
      }),
    ).toHaveAttribute('href', '/share');

    const approved = cardOf(mayaApproved.title);
    expect(within(approved).getByText('Approved')).toBeInTheDocument();
    expect(
      within(approved).getByText(`Live · ${mayaApproved.saveCount} saves`),
    ).toBeInTheDocument();
    expect(within(approved).getByRole('link', { name: mayaApproved.title })).toHaveAttribute(
      'href',
      `/ideas/${mayaApproved.id}`,
    );
  });

  it('says 1 save in the singular', async () => {
    ideaStore.set(
      ideaFixtures.map((i) => (i.id === mayaApproved.id ? { ...i, saveCount: 1 } : { ...i })),
    );
    renderApp('/profile');
    expect(await screen.findByText('Live · 1 save')).toBeInTheDocument();
  });

  it('shows a loading status while ideas load', async () => {
    renderApp('/profile');
    expect(await screen.findByText('Loading your ideas…')).toBeInTheDocument();
    await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' });
    expect(screen.queryByText('Loading your ideas…')).not.toBeInTheDocument();
  });

  it('empty state', async () => {
    ideaStore.set([]);
    const { user, router } = renderApp('/profile');
    expect(await screen.findByText("You haven't shared an idea yet.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Got a date you'd happily go on again? Share it, and once an admin approves it, everyone can find it on Home.",
      ),
    ).toBeInTheDocument();
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Share an idea' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/share'));
  });

  it('error state retries', async () => {
    server.use(
      http.get(
        '*/api/v1/me/ideas',
        () => HttpResponse.json({ error: { code: 'X', message: 'no' } }, { status: 500 }),
        { once: true },
      ),
    );
    const { user } = renderApp('/profile');
    expect(
      (await screen.findByText("We couldn't load your ideas.")).closest('[role="alert"]'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' }),
    ).toBeInTheDocument();
  });

  it('shows Show more when there is another page', async () => {
    const base = ideaFixtures.find((i) => i.status === 'pending')!;
    server.use(
      http.get('*/api/v1/me/ideas', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
        return HttpResponse.json({
          items: [{ ...base, id: `64b00000000000000000099${page}`, title: `Page ${page} idea` }],
          page,
          pageSize: 1,
          total: 2,
        });
      }),
    );
    const { user } = renderApp('/profile');
    await screen.findByRole('heading', { level: 3, name: 'Page 1 idea' });
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Page 2 idea' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
  });

  it('logged out goes to login', async () => {
    authStore.logout();
    const { router } = renderApp('/profile');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain('next=%2Fprofile');
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/profile');
    await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' });
    await expectNoAxeViolations(container);
  });
});

describe('Profile with a 50-character name', () => {
  it('wraps the name and breaks the email at the @ and dots', async () => {
    login(
      'Maria Fernanda Castellanos-Villalobos y de la Cruz',
      'mariafernanda.castellanos@example.com',
    );
    const { container } = renderApp('/profile');
    const h1 = await screen.findByRole('heading', {
      level: 1,
      name: 'Maria Fernanda Castellanos-Villalobos y de la Cruz',
    });
    expect(h1.className).toContain('[overflow-wrap:anywhere]');
    expect(h1.className).not.toContain('truncate');
    expect(container.querySelectorAll('wbr').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('@example.com')).toHaveClass('whitespace-nowrap');
    await screen.findByRole('heading', { level: 2, name: /Your ideas/ });
  });
});

describe('Profile show more failure', () => {
  it('keeps the grid and shows an error toast', async () => {
    login();
    const base = ideaFixtures.find((i) => i.status === 'pending')!;
    server.use(
      http.get('*/api/v1/me/ideas', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
        if (page > 1)
          return HttpResponse.json({ error: { code: 'X', message: 'no' } }, { status: 500 });
        return HttpResponse.json({
          items: [{ ...base, title: 'Page 1 idea' }],
          page,
          pageSize: 1,
          total: 2,
        });
      }),
    );
    const { user } = renderApp('/profile');
    await screen.findByRole('heading', { level: 3, name: 'Page 1 idea' });
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText(/We couldn't load more ideas/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Page 1 idea' })).toBeInTheDocument();
  });
});

describe('Profile tabs and Saved', () => {
  const farmers = ideaFixtures.find((i) => i.title.startsWith('A slow Saturday'))!;
  const golden = ideaFixtures.find((i) => i.title === 'Golden-hour viewpoint drive')!;
  const massage = ideaFixtures.find((i) => i.title === 'Couples massage')!;
  const savedTitles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

  beforeEach(() => login());

  it('has tabs "Your ideas 5" and "Saved 3", and #saved opens Saved', async () => {
    const { container } = renderApp('/profile#saved');
    expect(await screen.findByRole('tab', { name: 'Your ideas 5' })).toBeInTheDocument();
    const saved = await screen.findByRole('tab', { name: 'Saved 3' });
    expect(saved).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
    expect(document.title).toBe("Saved ideas · It's a Date");
    await expectNoAxeViolations(container);
  });

  it('opens Your ideas by default and follows the tab in the title', async () => {
    const { user, container } = renderApp('/profile');
    await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' });
    expect(document.title).toBe("Your ideas · It's a Date");
    await user.click(await screen.findByRole('tab', { name: 'Saved 3' }));
    await screen.findByRole('heading', { level: 3, name: golden.title });
    expect(document.title).toBe("Saved ideas · It's a Date");
    await expectNoAxeViolations(container);
  });

  it('Saved empty state', async () => {
    engagementStore.seedSaves(mayaId, []);
    renderApp('/profile#saved');
    expect(await screen.findByText('Nothing saved yet.')).toBeInTheDocument();
    expect(screen.getByText('Tap the heart on any idea to save it for later.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse ideas' })).toHaveAttribute('href', '/');
  });

  it('Saved loading and error', async () => {
    engagementStore.failNext(500);
    const { user } = renderApp('/profile#saved');
    expect(await screen.findByText('Loading your saved ideas…')).toBeInTheDocument();
    expect(await screen.findByText("We couldn't load your saved ideas.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
  });

  it('un-save hides the card, Undo puts it back in place and focuses its heart', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    const before = savedTitles();
    expect(before).toEqual([farmers.title, golden.title, massage.title]);

    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 3, name: golden.title })).toBeNull(),
    );
    expect(await screen.findByText('Removed from your saved ideas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Save ${massage.title}` })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
    expect(savedTitles()).toEqual(before);
    expect(await screen.findByText('Back in your saved ideas.')).toBeInTheDocument();
    const heart = screen.getByRole('button', { name: `Save ${golden.title}` });
    expect(heart).toHaveFocus();
    expect(heart).toHaveAttribute('aria-pressed', 'true');
  });

  it('a failed un-save brings the card back with the error toast', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    engagementStore.failNext(500);
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    expect(await screen.findByText("We couldn't remove that. Try again.")).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
    expect(savedTitles()).toEqual([farmers.title, golden.title, massage.title]);
  });

  it('two un-saves, then Undo on the first, brings back only the first', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    await screen.findByText('Removed from your saved ideas.');
    await user.click(screen.getByRole('button', { name: `Save ${massage.title}` }));
    await waitFor(() =>
      expect(screen.getAllByText('Removed from your saved ideas.')).toHaveLength(2),
    );
    expect(savedTitles()).toEqual([farmers.title]);

    await user.click(screen.getAllByRole('button', { name: 'Undo' })[0]!);
    expect(await screen.findByText('Back in your saved ideas.')).toBeInTheDocument();
    expect(savedTitles()).toEqual([farmers.title, golden.title]);
    expect(screen.getByRole('button', { name: `Save ${golden.title}` })).toHaveFocus();
  });

  it('un-saving the first card focuses the next heart, the last card the one before', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    await user.click(screen.getByRole('button', { name: `Save ${farmers.title}` }));
    await screen.findByText('Removed from your saved ideas.');
    expect(screen.getByRole('button', { name: `Save ${golden.title}` })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: `Save ${massage.title}` }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 3, name: massage.title })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: `Save ${golden.title}` })).toHaveFocus();
  });

  it('the panel bar counts saved ideas, in step with the tab, through un-save and Undo', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    expect(screen.getByText('3 saved ideas')).toBeInTheDocument();
    expect(screen.getByText('Use the heart on a card to take it off this list.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    expect(await screen.findByText('2 saved ideas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('3 saved ideas')).toBeInTheDocument();
  });

  it('the panel bar says "1 saved idea" and goes away at 0', async () => {
    engagementStore.seedSaves(mayaId, [golden.id]);
    const { user } = renderApp('/profile#saved');
    expect(await screen.findByText('1 saved idea')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    expect(await screen.findByText('Nothing saved yet.')).toBeInTheDocument();
    expect(screen.queryByText(/saved ideas?$/)).not.toBeInTheDocument();
    expect(
      screen.queryByText('Use the heart on a card to take it off this list.'),
    ).not.toBeInTheDocument();
  });

  it('the Saved count follows un-saves and Undo', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    expect(screen.getByRole('tab', { name: 'Saved 3' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    await screen.findByText('Removed from your saved ideas.');
    expect(await screen.findByRole('tab', { name: 'Saved 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText('Back in your saved ideas.');
    expect(screen.getByRole('tab', { name: 'Saved 3' })).toBeInTheDocument();
  });

  it('Undo after leaving the tab and coming back says so and lists the idea', async () => {
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    await screen.findByText('Removed from your saved ideas.');

    await user.click(screen.getByRole('tab', { name: /^Your ideas/ }));
    await screen.findByRole('heading', { level: 3, name: 'Sunday pastry walk' });
    // Hold the reload that coming back starts, to see what shows meanwhile.
    let reloaded = false;
    server.use(
      http.get(
        '*/api/v1/me/saved',
        async () => {
          await delay(150);
          reloaded = true;
        },
        { once: true },
      ),
    );
    await user.click(screen.getByRole('tab', { name: /^Saved/ }));
    // The un-saved card stays hidden while the list reloads.
    await screen.findByRole('heading', { level: 3, name: farmers.title });
    expect(screen.queryByRole('heading', { level: 3, name: golden.title })).toBeNull();
    await waitFor(() => expect(reloaded).toBe(true));

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Back in your saved ideas.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Saved 3' })).toBeInTheDocument();
  });

  it('Show more after un-saves lists every remaining saved idea', async () => {
    const base = ideaFixtures.find((i) => i.status === 'approved')!;
    const bulk = Array.from({ length: 30 }, (_, i) => ({
      ...base,
      id: `64b2${String(i + 1).padStart(20, '0')}`,
      title: `Saved idea ${i + 1}`,
    }));
    ideaStore.set(bulk);
    engagementStore.seedSaves(
      mayaId,
      bulk.map((i) => i.id),
    );
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: 'Saved idea 24' });
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(24);

    await user.click(screen.getByRole('button', { name: 'Save Saved idea 1' }));
    await screen.findByText('Removed from your saved ideas.');
    await user.click(screen.getByRole('button', { name: 'Save Saved idea 2' }));
    await waitFor(() =>
      expect(screen.getAllByText('Removed from your saved ideas.')).toHaveLength(2),
    );

    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Saved idea 30' })).toBeVisible();
    expect(savedTitles()).toEqual(bulk.slice(2).map((i) => i.title));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Saved 28' })).toBeInTheDocument();
  });

  it('un-saving every card on screen still offers Show more, not the empty state', async () => {
    engagementStore.savedPageSize(2);
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    expect(savedTitles()).toEqual([farmers.title, golden.title]);
    await user.click(screen.getByRole('button', { name: `Save ${farmers.title}` }));
    await screen.findByText('Removed from your saved ideas.');
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    await waitFor(() =>
      expect(screen.getAllByText('Removed from your saved ideas.')).toHaveLength(2),
    );

    expect(screen.queryByText('Nothing saved yet.')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Saved 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('heading', { level: 3, name: massage.title })).toBeVisible();
    expect(savedTitles()).toEqual([massage.title]);
  });

  it('un-saving the last card shows the empty state and focuses the panel', async () => {
    engagementStore.seedSaves(mayaId, [golden.id]);
    const { user } = renderApp('/profile#saved');
    await screen.findByRole('heading', { level: 3, name: golden.title });
    await user.click(screen.getByRole('button', { name: `Save ${golden.title}` }));
    expect(await screen.findByText('Nothing saved yet.')).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('heading', { level: 3, name: golden.title })).toBeVisible();
  });
});
