import { idParamsSchema, ratingSchema, type IdeaDTO, type ValidationIssue } from '@itsadate/shared';
import { http, HttpResponse, type RequestHandler } from 'msw';
import { ideaFixtures } from '../fixtures/ideas';
import { mayaId } from '../fixtures/users';
import { authStore } from './auth-store';
import { ideaStore } from './ideas-handlers';

// Who saved and rated what. Fixtures carry Maya's; everyone else starts blank.
let saves = new Map<string, string[]>();
let ratings = new Map<string, Map<string, number>>();
let failure: number | null = null;
let savedPageSize: number | null = null;

function seed(): void {
  saves = new Map([[mayaId, ideaFixtures.filter((i) => i.saved).map((i) => i.id)]]);
  ratings = new Map([
    [
      mayaId,
      new Map(
        ideaFixtures.flatMap((i): Array<[string, number]> =>
          i.myRating === null ? [] : [[i.id, i.myRating]],
        ),
      ),
    ],
  ]);
  failure = null;
  savedPageSize = null;
}
seed();

export const engagementStore = {
  reset: seed,
  /** Makes the next saves or ratings request answer with this status. */
  failNext(status: number): void {
    failure = status;
  },
  /** Sets a user's saves, newest first. */
  seedSaves(userId: string, ideaIds: string[]): void {
    saves.set(userId, [...ideaIds]);
  },
  /** Makes `GET /me/saved` answer pages of this size, whatever the client asks for. */
  savedPageSize(size: number): void {
    savedPageSize = size;
  },
};

function errorResponse(status: number, code: string, message: string, details?: unknown) {
  return HttpResponse.json({ error: { code, message, details } }, { status });
}

const FAILURES: Record<number, [string, string]> = {
  401: ['UNAUTHORIZED', 'Please log in'],
  404: ['NOT_FOUND', 'Idea not found'],
  500: ['INTERNAL', 'Something went wrong'],
};

function injectedFailure() {
  if (failure === null) return null;
  const status = failure;
  failure = null;
  const [code, message] = FAILURES[status] ?? ['ERROR', 'Something went wrong'];
  return errorResponse(status, code, message);
}

const mySaves = (userId: string) => saves.get(userId) ?? [];
const myRatings = (userId: string) => ratings.get(userId) ?? new Map<string, number>();

/** The idea as this user sees it. */
function view(idea: IdeaDTO, userId: string): IdeaDTO {
  return {
    ...idea,
    saved: mySaves(userId).includes(idea.id),
    myRating: myRatings(userId).get(idea.id) ?? null,
  };
}

function commit(updated: IdeaDTO, userId: string): IdeaDTO {
  // Maya's fixtures keep her state on the idea itself, so the other handlers see it too.
  ideaStore.set(
    ideaStore
      .all()
      .map((i) =>
        i.id !== updated.id
          ? i
          : userId === mayaId
            ? updated
            : { ...updated, saved: i.saved, myRating: i.myRating },
      ),
  );
  return updated;
}

type Gate =
  { error: Response } | { error?: undefined; userId: string; idea: IdeaDTO; body: unknown };

async function gate(params: unknown, request: Request, withBody: boolean): Promise<Gate> {
  const injected = injectedFailure();
  if (injected) return { error: injected };
  const user = authStore.sessionUser();
  if (!user) return { error: errorResponse(401, 'UNAUTHORIZED', 'Please log in') };
  const parsedId = idParamsSchema.safeParse(params);
  const body: unknown = withBody ? await request.json().catch(() => ({})) : undefined;
  if (!parsedId.success) {
    const issues: ValidationIssue[] = parsedId.error.issues.map((i) => ({
      location: 'params',
      path: i.path.map(String).join('.'),
      message: i.message,
    }));
    return { error: errorResponse(422, 'VALIDATION', 'Check the highlighted fields', { issues }) };
  }
  const idea = ideaStore.find(parsedId.data.id);
  if (!idea || idea.status !== 'approved') {
    return { error: errorResponse(404, 'NOT_FOUND', 'Idea not found') };
  }
  return { userId: user.id, idea, body };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function setSaved(idea: IdeaDTO, userId: string, save: boolean): IdeaDTO {
  const was = mySaves(userId).includes(idea.id);
  if (save && !was) saves.set(userId, [idea.id, ...mySaves(userId)]);
  if (!save && was)
    saves.set(
      userId,
      mySaves(userId).filter((id) => id !== idea.id),
    );
  const delta = Number(save) - Number(was);
  return commit(view({ ...idea, saveCount: Math.max(0, idea.saveCount + delta) }, userId), userId);
}

function setRating(idea: IdeaDTO, userId: string, value: number | null): IdeaDTO {
  const previous = myRatings(userId).get(idea.id);
  const mine = new Map(myRatings(userId));
  if (value === null) mine.delete(idea.id);
  else mine.set(idea.id, value);
  ratings.set(userId, mine);
  // The fixture average includes this user's old rating; swap it for the new one.
  const othersCount = idea.ratingCount - (previous === undefined ? 0 : 1);
  const othersSum = idea.ratingAvg * idea.ratingCount - (previous ?? 0);
  const count = othersCount + (value === null ? 0 : 1);
  const avg = count === 0 ? 0 : round1((othersSum + (value ?? 0)) / count);
  return commit(view({ ...idea, ratingCount: count, ratingAvg: avg }, userId), userId);
}

export const engagementHandlers: RequestHandler[] = [
  http.put('*/api/v1/ideas/:id/save', async ({ params, request }) => {
    const g = await gate(params, request, false);
    if (g.error) return g.error;
    return HttpResponse.json(setSaved(g.idea, g.userId, true));
  }),

  http.delete('*/api/v1/ideas/:id/save', async ({ params, request }) => {
    const g = await gate(params, request, false);
    if (g.error) return g.error;
    return HttpResponse.json(setSaved(g.idea, g.userId, false));
  }),

  http.put('*/api/v1/ideas/:id/rating', async ({ params, request }) => {
    const g = await gate(params, request, true);
    if (g.error) return g.error;
    const parsed = ratingSchema.safeParse(g.body);
    if (!parsed.success) {
      const issues: ValidationIssue[] = parsed.error.issues.map((i) => ({
        location: 'body',
        path: i.path.map(String).join('.'),
        message: i.message,
      }));
      return errorResponse(422, 'VALIDATION', 'Check the highlighted fields', { issues });
    }
    return HttpResponse.json(setRating(g.idea, g.userId, parsed.data.value));
  }),

  http.delete('*/api/v1/ideas/:id/rating', async ({ params, request }) => {
    const g = await gate(params, request, false);
    if (g.error) return g.error;
    return HttpResponse.json(setRating(g.idea, g.userId, null));
  }),

  http.get('*/api/v1/me/saved', ({ request }) => {
    const injected = injectedFailure();
    if (injected) return injected;
    const user = authStore.sessionUser();
    if (!user) return errorResponse(401, 'UNAUTHORIZED', 'Please log in');
    const sp = new URL(request.url).searchParams;
    const page = Math.max(1, Number(sp.get('page')) || 1);
    const pageSize = savedPageSize ?? Math.min(48, Math.max(1, Number(sp.get('pageSize')) || 24));
    // Newest save first; ideas that are gone or no longer approved are left out.
    const mine = mySaves(user.id).flatMap((id) => {
      const idea = ideaStore.find(id);
      return idea?.status === 'approved' ? [view(idea, user.id)] : [];
    });
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      items: mine.slice(start, start + pageSize),
      page,
      pageSize,
      total: mine.length,
    });
  }),
];
