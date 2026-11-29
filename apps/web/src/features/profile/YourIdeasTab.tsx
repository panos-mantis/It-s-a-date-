import type { IdeaDTO } from '@itsadate/shared';
import { Lightbulb, Plus, WifiOff } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { paths } from '../../app/paths';
import { Button, buttonClasses, Card, CardSkeleton, Chip, EmptyState } from '../../components/ui';
import { ideaMeta } from '../../lib/labels';
import { tagIcon } from '../../lib/tag-icons';
import { useShowMore } from '../../lib/use-show-more';
import { useMyIdeas } from '../ideas/api';

const grid = 'grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

function statusLine(idea: IdeaDTO): string {
  if (idea.status === 'pending') return 'Waiting for review';
  if (idea.status === 'rejected') return 'Not approved this time';
  return `Live · ${idea.saveCount} ${idea.saveCount === 1 ? 'save' : 'saves'}`;
}

function MyIdeaCard({ idea }: { idea: IdeaDTO }) {
  const titleId = useId();
  return (
    <Card
      // Only approved ideas are public, so only they link.
      href={idea.status === 'approved' ? paths.idea(idea.id) : undefined}
      title={idea.title}
      titleId={titleId}
      // The photo repeats the title next to it, so it is decorative (empty alt).
      image={idea.image ? { src: idea.image.url, alt: '' } : null}
      meta={ideaMeta(idea)}
      status={{ tone: idea.status, line: statusLine(idea) }}
      statusAction={
        idea.status === 'rejected' ? (
          <Link
            to={paths.share}
            aria-describedby={titleId}
            className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-accent-ink hover:underline"
          >
            Share it again with changes
          </Link>
        ) : undefined
      }
      chip={
        idea.tags.length > 0 ? (
          <>
            {idea.tags.map((tag) => (
              <Chip key={tag.id} icon={tagIcon(tag.icon)}>
                {tag.name}
              </Chip>
            ))}
          </>
        ) : undefined
      }
    />
  );
}

export function YourIdeasTab() {
  const ideas = useMyIdeas();
  const showMore = useShowMore(ideas, 'ideas');
  const items = ideas.data?.pages.flatMap((p) => p.items) ?? [];

  let body;
  if (ideas.isPending) {
    body = (
      <div aria-busy="true">
        <p role="status" className="mb-4 text-sm text-muted">
          Loading your ideas…
        </p>
        <div className={grid}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={i >= 2 ? 'hidden lg:block' : undefined}>
              <CardSkeleton />
            </div>
          ))}
        </div>
      </div>
    );
  } else if (ideas.isError && items.length === 0) {
    body = (
      <div role="alert">
        <EmptyState
          icon={WifiOff}
          title="We couldn't load your ideas."
          body="Check your connection and try again. Nothing you shared is lost."
          action={
            <Button busy={ideas.isFetching} onClick={() => void ideas.refetch()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        icon={Lightbulb}
        title="You haven't shared an idea yet."
        body="Got a date you'd happily go on again? Share it, and once an admin approves it, everyone can find it on Home."
        action={
          <Link to={paths.share} className={buttonClasses()}>
            Share an idea
          </Link>
        }
      />
    );
  } else {
    body = (
      <>
        <div className={grid}>
          {items.map((idea) => (
            <MyIdeaCard key={idea.id} idea={idea} />
          ))}
        </div>
        {ideas.hasNextPage && (
          <div className="mt-12 flex justify-center">
            <Button
              variant="secondary"
              busy={ideas.isFetchingNextPage}
              onClick={() => void showMore()}
            >
              Show more
            </Button>
          </div>
        )}
      </>
    );
  }

  const showBar = ideas.isSuccess && items.length > 0;

  return (
    <>
      <h2 className="sr-only">Your ideas</h2>
      {showBar && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="text-sm text-muted">
            Only you can see ideas that are pending review or not approved.
          </p>
          <Link to={paths.share} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
            <Plus aria-hidden="true" size={16} strokeWidth={1.75} />
            Share an idea
          </Link>
        </div>
      )}
      {body}
    </>
  );
}
