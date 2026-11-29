import type { UserDTO } from '@itsadate/shared';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { useToast } from '../../components/ui';
import { useLogout } from '../../features/auth/api';
import { paths } from '../paths';
import { useProfileCurrent } from './profile-current';

const itemClasses =
  'block w-full rounded-sm px-3 py-2.5 text-left text-sm font-medium text-fg cursor-pointer hover:bg-surface-sunk ' +
  'aria-[current=page]:font-semibold disabled:opacity-60';

export function AccountMenu({ user }: { user: UserDTO }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const navigate = useNavigate();
  const toast = useToast();
  const logout = useLogout({ beforeClear: () => void navigate(paths.home) });
  const ideasCurrent = useProfileCurrent('ideas');
  const savedCurrent = useProfileCurrent('saved');
  const firstName = user.name.trim().split(/\s+/)[0] ?? user.name;
  const initial = (firstName[0] ?? '?').toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Handled here: the capture listener below runs before a toast's, which then skips it.
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  async function handleLogout() {
    setOpen(false);
    try {
      // mutateAsync settles even if this component unmounts when the session clears.
      await logout.mutateAsync();
    } catch {
      toast.show("We couldn't log you out. Try again.", { tone: 'error' });
      return;
    }
    toast.show("You're logged out. See you soon.", { tone: 'success' });
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account menu for ${user.name}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border border-border bg-surface py-1 pl-1 pr-2 text-sm font-medium text-fg motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-friendly hover:bg-surface-sunk sm:pr-3"
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-pill bg-accent-soft text-sm font-semibold text-accent-ink"
        >
          {initial}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">
          {firstName}
        </span>
        <ChevronDown aria-hidden="true" size={16} strokeWidth={1.75} className="text-muted" />
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Your account"
          className="absolute right-0 top-full z-20 mt-2 flex w-48 flex-col gap-1 rounded-md border border-border bg-surface p-2 shadow-raised"
        >
          <Link
            to={`${paths.profile}#ideas`}
            aria-current={ideasCurrent}
            className={itemClasses}
            onClick={() => setOpen(false)}
          >
            Your ideas
          </Link>
          <Link
            to={`${paths.profile}#saved`}
            aria-current={savedCurrent}
            className={itemClasses}
            onClick={() => setOpen(false)}
          >
            Saved ideas
          </Link>
          {user.role === 'admin' && (
            <NavLink to={paths.admin} end className={itemClasses} onClick={() => setOpen(false)}>
              Admin
            </NavLink>
          )}
          <button type="button" className={itemClasses} onClick={() => void handleLogout()}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
