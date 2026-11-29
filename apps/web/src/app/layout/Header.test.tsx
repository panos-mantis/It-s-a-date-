import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../../test/axe';
import { authStore } from '../../test/msw/handlers';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

function login(role: 'user' | 'admin' = 'user') {
  authStore.addUser({ name: 'Ana Lopez', email: 'ana@x.com', password: 'secret123', role });
  authStore.loginAs('ana@x.com');
}

const menuButton = () => screen.findByRole('button', { name: 'Account menu for Ana Lopez' });

describe('Header', () => {
  it('shows Log in and Sign up when logged out', async () => {
    renderApp('/');
    const header = await screen.findByRole('banner');
    expect(await within(header).findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(within(header).getByRole('link', { name: 'Sign up' })).toHaveAttribute(
      'href',
      '/signup',
    );
    expect(within(header).getByRole('link', { name: /Share an idea/ })).toBeInTheDocument();
  });

  it('desktop shows Your ideas; the current link has aria-current', async () => {
    login();
    const first = renderApp('/profile');
    const header = await screen.findByRole('banner');
    await within(header).findByRole('button', { name: /Account menu/ });
    const ideas = within(header).getByRole('link', { name: 'Your ideas' });
    expect(ideas).toHaveAttribute('href', '/profile');
    expect(ideas).toHaveAttribute('aria-current', 'page');
    expect(within(header).getByRole('link', { name: 'Share an idea' })).not.toHaveAttribute(
      'aria-current',
    );
    first.unmount();

    renderApp('/');
    const home = await screen.findByRole('banner');
    await within(home).findByRole('button', { name: /Account menu/ });
    expect(within(home).getByRole('link', { name: 'Your ideas' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('phone share link is named "Share an idea" and has a short visible label', async () => {
    renderApp('/');
    const header = await screen.findByRole('banner');
    const share = await within(header).findByRole('link', { name: 'Share an idea' });
    expect(share).toHaveAttribute('href', '/share');
    expect(within(share).getByText('Share')).toHaveAttribute('aria-hidden', 'true');
  });

  it('marks the current auth link', async () => {
    renderApp('/signup');
    const header = await screen.findByRole('banner');
    expect(await within(header).findByRole('link', { name: 'Sign up' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(header).getByRole('link', { name: 'Log in' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('shows the account menu when logged in', async () => {
    login();
    renderApp('/');
    expect(await menuButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('menu lists Admin only for admins', async () => {
    login('user');
    const first = renderApp('/');
    await first.user.click(await menuButton());
    const firstMenu = within(screen.getByRole('group', { name: 'Your account' }));
    expect(firstMenu.getByRole('link', { name: 'Your ideas' })).toHaveAttribute(
      'href',
      '/profile#ideas',
    );
    expect(firstMenu.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    first.unmount();

    authStore.reset();
    login('admin');
    const second = renderApp('/');
    await second.user.click(await menuButton());
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('menu closes on Escape', async () => {
    login();
    const { user } = renderApp('/');
    const button = await menuButton();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('one Escape closes the menu and leaves a toast for the next Escape', async () => {
    login();
    server.use(
      http.post('*/api/v1/auth/logout', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Boom' } }, { status: 500 }),
      ),
    );
    const { user } = renderApp('/');
    const button = await menuButton();
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText("We couldn't log you out. Try again.")).toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText("We couldn't log you out. Try again.")).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByText("We couldn't log you out. Try again.")).not.toBeInTheDocument(),
    );
  });

  it('account menu order and the Saved ideas link', async () => {
    login('admin');
    const { user } = renderApp('/');
    await user.click(await menuButton());
    const menu = within(screen.getByRole('group', { name: 'Your account' }));
    expect(menu.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Your ideas',
      'Saved ideas',
      'Admin',
    ]);
    expect(menu.getByRole('link', { name: 'Your ideas' })).toHaveAttribute(
      'href',
      '/profile#ideas',
    );
    expect(menu.getByRole('link', { name: 'Saved ideas' })).toHaveAttribute(
      'href',
      '/profile#saved',
    );
    expect(menu.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('current mark follows the hash', async () => {
    login();
    const { user, router } = renderApp('/profile#saved');
    const header = await screen.findByRole('banner');
    const headerLink = await within(header).findByRole('link', { name: 'Your ideas' });
    expect(headerLink).not.toHaveAttribute('aria-current');
    await user.click(await menuButton());
    const menu = within(screen.getByRole('group', { name: 'Your account' }));
    expect(menu.getByRole('link', { name: 'Saved ideas' })).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('link', { name: 'Your ideas' })).not.toHaveAttribute('aria-current');
    await user.click(menu.getByRole('link', { name: 'Your ideas' }));
    await waitFor(() => expect(router.state.location.hash).toBe('#ideas'));
    expect(headerLink).toHaveAttribute('aria-current', 'page');
  });

  it('a bare /profile counts as #ideas', async () => {
    login();
    const { user } = renderApp('/profile');
    const header = await screen.findByRole('banner');
    expect(await within(header).findByRole('link', { name: 'Your ideas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(await menuButton());
    const menu = within(screen.getByRole('group', { name: 'Your account' }));
    expect(menu.getByRole('link', { name: 'Your ideas' })).toHaveAttribute('aria-current', 'page');
  });

  it('menu closes when an item is picked', async () => {
    login();
    const { user, router } = renderApp('/');
    const button = await menuButton();
    await user.click(button);
    await user.click(
      within(screen.getByRole('group', { name: 'Your account' })).getByRole('link', {
        name: 'Your ideas',
      }),
    );
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('menu closes on outside click', async () => {
    login();
    const { user } = renderApp('/');
    const button = await menuButton();
    await user.click(button);
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('logs out', async () => {
    login();
    const { user, router } = renderApp('/');
    await user.click(await menuButton());
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(await screen.findByText("You're logged out. See you soon.")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('logging out from a guarded page lands on home, not the login redirect', async () => {
    login();
    const { user, router } = renderApp('/profile');
    await user.click(await menuButton());
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText("You're logged out. See you soon.")).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.location.search).toBe('');
  });

  it('login page shows the retry state, not the form, when /me fails', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Boom' } }, { status: 500 }),
      ),
    );
    renderApp('/login');
    expect(await screen.findByText("We couldn't check your account.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('stays logged in when logout fails', async () => {
    login();
    server.use(
      http.post('*/api/v1/auth/logout', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Boom' } }, { status: 500 }),
      ),
    );
    const { user } = renderApp('/');
    await user.click(await menuButton());
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText("We couldn't log you out. Try again.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Account menu/ })).toBeVisible());
  });

  it('has no axe violations logged out', async () => {
    const { container } = renderApp('/');
    await screen.findByRole('link', { name: 'Log in' });
    await expectNoAxeViolations(container);
  });

  it('has no axe violations logged in with the menu open', async () => {
    login('admin');
    const { container, user } = renderApp('/');
    await user.click(await menuButton());
    await expectNoAxeViolations(container);
  });
});
