import { Fragment } from 'react';
import { useLocation } from 'react-router';
import { Tabs } from '../../components/ui';
import { useMe } from '../auth/api';
import { useMyIdeas } from '../ideas/api';
import { savedView, useSavedIdeas } from '../saves/api';
import { SavedTab } from './SavedTab';
import { YourIdeasTab } from './YourIdeasTab';

/** Break before the "@" and before each "." in the name part; the domain stays whole. */
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  if (at < 0) return <>{email}</>;
  const parts = email.slice(0, at).split('.');
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <>
              <wbr />.
            </>
          )}
          {part}
        </Fragment>
      ))}
      <wbr />
      <span className="whitespace-nowrap">{email.slice(at)}</span>
    </>
  );
}

function CountBadge({ total }: { total: number | undefined }) {
  if (total === undefined) return null;
  return (
    <span className="inline-grid h-[22px] min-w-6 place-items-center rounded-pill bg-surface-sunk px-[7px] font-body text-xs [font-variation-settings:normal] font-semibold tabular-nums text-fg">
      {total}
    </span>
  );
}

export function ProfilePage() {
  const me = useMe();
  const ideas = useMyIdeas();
  const saved = useSavedIdeas();
  const { hash } = useLocation();
  const user = me.data;
  const onSaved = hash === '#saved';

  return (
    <>
      <title>{onSaved ? "Saved ideas · It's a Date" : "Your ideas · It's a Date"}</title>
      <section
        aria-labelledby="profile-name"
        className="flex items-start gap-4 pb-6 pt-6 sm:items-center sm:gap-6 sm:pb-8 sm:pt-12"
      >
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-pill bg-accent-soft font-display text-[26px] font-medium leading-none text-accent-ink sm:size-22 sm:text-[38px]"
        >
          {user?.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1
            id="profile-name"
            className="text-balance text-[30px] font-medium leading-[1.08] tracking-[-0.025em] text-fg [overflow-wrap:anywhere] sm:text-[38px]"
          >
            {user?.name}
          </h1>
          <p className="text-sm text-muted [overflow-wrap:anywhere] sm:text-base">
            {user && <EmailText email={user.email} />}
          </p>
        </div>
      </section>

      <Tabs
        label="Your profile"
        tabs={[
          {
            id: 'ideas',
            label: (
              <>
                Your ideas{' '}
                <CountBadge total={ideas.isSuccess ? ideas.data.pages[0]?.total : undefined} />
              </>
            ),
            panel: <YourIdeasTab />,
          },
          {
            id: 'saved',
            label: (
              <>
                Saved{' '}
                <CountBadge total={saved.isSuccess ? savedView(saved.data).total : undefined} />
              </>
            ),
            panel: <SavedTab />,
          },
        ]}
      />
    </>
  );
}
