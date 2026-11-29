import type { IdeaDTO } from '@itsadate/shared';
import { Heart, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonClasses, CardSkeleton, EmptyState, useToast } from '../../components/ui';
import { paths } from '../../app/paths';
import { useShowMore } from '../../lib/use-show-more';
import { IdeaCard, ideaGridClasses } from '../ideas/IdeaGrid';
import { SaveButton } from '../saves/SaveButton';
import { useSavedIdeas, useToggleSave } from '../saves/api';

type Focus = { id: string | null };

/**
 * One saved card. It owns its own save mutation, so the request, its toasts and the Undo outlive
 * the card being hidden: a hidden card stays mounted and renders nothing.
 */
function SavedCard({
  idea,
  now,
  hidden,
  onHide,
  onShow,
}: {
  idea: IdeaDTO;
  now: number;
  hidden: boolean;
  onHide: (id: string) => void;
  onShow: (id: string, focus: boolean) => void;
}) {
  const toggle = useToggleSave(idea.id);
  const toast = useToast();

  function undo() {
    onShow(idea.id, true);
    toggle.mutate(
      { save: true },
      {
        onSuccess: () => toast.show('Back in your saved ideas.', { tone: 'success' }),
        onError: () => {
          onHide(idea.id);
          toast.show("We couldn't save that. Try again.", { tone: 'error' });
        },
      },
    );
  }

  function change(next: boolean) {
    if (next) {
      toggle.mutate({ save: true });
      return;
    }
    onHide(idea.id);
    toggle.mutate(
      { save: false },
      {
        onSuccess: () =>
          toast.show('Removed from your saved ideas.', {
            tone: 'info',
            action: { label: 'Undo', onAction: undo },
          }),
        onError: () => {
          onShow(idea.id, false);
          toast.show("We couldn't remove that. Try again.", { tone: 'error' });
        },
      },
    );
  }

  if (hidden) return null;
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
  const showMore = useShowMore(saved, 'ideas');
  const [now] = useState(Date.now);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState<Focus | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const items = saved.data?.pages.flatMap((p) => p.items) ?? [];

  // Runs after the render that hid or restored a card, when its neighbour's heart exists.
  useEffect(() => {
    if (!focus) return;
    const target =
      focus.id === null
        ? root.current?.closest<HTMLElement>('[role="tabpanel"]')
        : root.current?.querySelector<HTMLElement>(`[data-save-heart="${focus.id}"] button`);
    target?.focus();
  }, [focus]);

  function hide(id: string) {
    const visible = items.filter((i) => !hidden.has(i.id));
    const at = visible.findIndex((i) => i.id === id);
    const neighbour = visible[at + 1] ?? visible[at - 1];
    setHidden((current) => new Set(current).add(id));
    setFocus({ id: neighbour?.id ?? null });
  }

  function show(id: string, focusHeart: boolean) {
    setHidden((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    if (focusHeart) setFocus({ id });
  }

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

  if (saved.isError && items.length === 0) {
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

  const anyVisible = items.some((i) => !hidden.has(i.id));
  return (
    <div ref={root}>
      {heading}
      {!anyVisible && (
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
      {items.length > 0 && (
        <div className={ideaGridClasses}>
          {items.map((idea) => (
            <SavedCard
              key={idea.id}
              idea={idea}
              now={now}
              hidden={hidden.has(idea.id)}
              onHide={hide}
              onShow={show}
            />
          ))}
        </div>
      )}
      {anyVisible && saved.hasNextPage && (
        <div className="mt-12 flex justify-center">
          <Button
            variant="secondary"
            busy={saved.isFetchingNextPage}
            onClick={() => void showMore()}
          >
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
