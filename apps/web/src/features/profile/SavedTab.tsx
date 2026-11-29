import type { IdeaDTO } from '@itsadate/shared';
import { Heart, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonClasses, CardSkeleton, EmptyState, useToast } from '../../components/ui';
import { paths } from '../../app/paths';
import { useShowMore } from '../../lib/use-show-more';
import { IdeaCard, ideaGridClasses } from '../ideas/IdeaGrid';
import { SaveButton } from '../saves/SaveButton';
import { savedView, useSavedIdeas, useToggleSave } from '../saves/api';

/** Where focus goes once it can: a card's heart, or the panel itself (`null`). */
type Focus = { id: string | null };

/**
 * One saved card. An un-saved idea keeps `saved: false` in the cache and renders nothing, so
 * Undo brings it back in place. The toasts hang off the request's promise, which settles even
 * after the tab has unmounted (switching tabs, leaving the page).
 */
function SavedCard({
  idea,
  now,
  onHide,
  onFocusHeart,
}: {
  idea: IdeaDTO;
  now: number;
  onHide: (id: string) => void;
  onFocusHeart: (id: string) => void;
}) {
  const toggle = useToggleSave(idea.id);
  const toast = useToast();

  function save(focusHeart: boolean) {
    if (focusHeart) onFocusHeart(idea.id);
    void toggle.mutateAsync({ save: true }).then(
      () => toast.show('Back in your saved ideas.', { tone: 'success' }),
      () => toast.show("We couldn't save that. Try again.", { tone: 'error' }),
    );
  }

  function change(next: boolean) {
    if (next) {
      save(false);
      return;
    }
    onHide(idea.id);
    void toggle.mutateAsync({ save: false }).then(
      () =>
        toast.show('Removed from your saved ideas.', {
          tone: 'info',
          action: { label: 'Undo', onAction: () => save(true) },
        }),
      () => toast.show("We couldn't remove that. Try again.", { tone: 'error' }),
    );
  }

  if (!idea.saved) return null;
  return (
    <IdeaCard
      idea={idea}
      now={now}
      action={
        <div data-save-heart={idea.id}>
          <SaveButton idea={idea} variant="round" onToggle={change} />
        </div>
      }
    />
  );
}

export function SavedTab() {
  const saved = useSavedIdeas();
  const [now] = useState(Date.now);
  const [refreshing, setRefreshing] = useState(false);
  const pendingFocus = useRef<Focus | null>(null);
  const [, setFocusRequest] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  const all = saved.data?.pages.flatMap((p) => p.items) ?? [];
  const { items: visible, removed, total } = savedView(saved.data);

  // After each render, until the target exists: a restored card's heart appears only once the
  // cache has it back.
  useEffect(() => {
    const want = pendingFocus.current;
    if (!want) return;
    const target =
      want.id === null
        ? root.current?.closest<HTMLElement>('[role="tabpanel"]')
        : root.current?.querySelector<HTMLElement>(`[data-save-heart="${want.id}"] button`);
    if (!target) return;
    pendingFocus.current = null;
    target.focus();
  });

  function requestFocus(focus: Focus) {
    pendingFocus.current = focus;
    setFocusRequest((n) => n + 1);
  }

  function hide(id: string) {
    const at = visible.findIndex((i) => i.id === id);
    const neighbour = visible[at + 1] ?? visible[at - 1];
    requestFocus({ id: neighbour?.id ?? null });
  }

  // Each un-save moves every later save up one place on the server, so the next page by number
  // would skip some. Reload the pages on screen first, then fetch the next one (no request when
  // the reload shows there is none).
  const showMore = useShowMore(
    {
      fetchNextPage: async () => {
        if (removed > 0) {
          setRefreshing(true);
          const result = await saved.refetch().finally(() => setRefreshing(false));
          if (result.isError) return { isFetchNextPageError: true };
        }
        return saved.fetchNextPage();
      },
    },
    'ideas',
  );

  const heading = <h2 className="sr-only">Saved ideas</h2>;

  if (saved.isPending) {
    return (
      <div ref={root} aria-busy="true">
        {heading}
        <p role="status" className="mb-4 text-sm text-muted">
          Loading your saved ideas…
        </p>
        <div className={ideaGridClasses}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={i >= 2 ? 'hidden lg:block' : undefined}>
              <CardSkeleton />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (saved.isError && all.length === 0) {
    return (
      <div ref={root} role="alert">
        {heading}
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your saved ideas."
          body="Check your connection and try again."
          action={
            <Button busy={saved.isFetching} onClick={() => void saved.refetch()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div ref={root}>
      {heading}
      {visible.length === 0 && !saved.hasNextPage && (
        <EmptyState
          icon={Heart}
          title="Nothing saved yet."
          body="Tap the heart on any idea to save it for later."
          action={
            <Link to={paths.home} className={buttonClasses()}>
              Browse ideas
            </Link>
          }
        />
      )}
      {total !== undefined && total > 0 && (
        <p className="mb-6 flex flex-col gap-0.5">
          <strong className="text-base font-semibold">
            {total === 1 ? '1 saved idea' : `${total} saved ideas`}
          </strong>
          <span className="text-sm text-muted">
            Use the heart on a card to take it off this list.
          </span>
        </p>
      )}
      {all.length > 0 && (
        <div className={ideaGridClasses}>
          {all.map((idea) => (
            <SavedCard
              key={idea.id}
              idea={idea}
              now={now}
              onHide={hide}
              onFocusHeart={(id) => requestFocus({ id })}
            />
          ))}
        </div>
      )}
      {saved.hasNextPage && (
        <div className="mt-12 flex justify-center">
          <Button
            variant="secondary"
            busy={refreshing || saved.isFetchingNextPage}
            onClick={() => void showMore()}
          >
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
