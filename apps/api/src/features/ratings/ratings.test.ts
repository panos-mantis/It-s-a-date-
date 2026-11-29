import { Types } from 'mongoose';
import request from 'supertest';
import type { IdeaDTO } from '@itsadate/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { RatingModel } from '../../models/rating.js';
import { createTestUser } from '../../test/auth.js';
import { useTestDb } from '../../test/db.js';
import { testEnv } from '../../test/env.js';
import { createTestIdea } from '../../test/factories.js';
import { errorOf } from '../../test/http.js';

useTestDb();

const app = createApp({ env: testEnv() });
const url = (id: string | Types.ObjectId) => `/api/v1/ideas/${String(id)}/rating`;
const put = (id: string | Types.ObjectId, cookie?: string, body: unknown = { value: 4 }) => {
  const r = request(app).put(url(id));
  if (cookie) void r.set('Cookie', cookie);
  return r.send(body as object);
};
const del = (id: string | Types.ObjectId, cookie?: string) => {
  const r = request(app).delete(url(id));
  if (cookie) void r.set('Cookie', cookie);
  return r;
};

async function seed() {
  const creator = await createTestUser();
  const idea = await createTestIdea({ creator: creator.user._id });
  return { creator, idea };
}

describe('PUT /ideas/:id/rating', () => {
  it('creates a rating and returns the idea', async () => {
    const { creator, idea } = await seed();
    const res = await put(idea._id, creator.cookie);
    const dto = res.body as IdeaDTO;
    expect(res.status).toBe(200);
    expect(dto).toMatchObject({ myRating: 4, ratingAvg: 4, ratingCount: 1 });
  });

  it('changes an existing rating', async () => {
    const { creator, idea } = await seed();
    await put(idea._id, creator.cookie, { value: 4 });
    const res = await put(idea._id, creator.cookie, { value: 2 });
    expect(res.body).toMatchObject({ myRating: 2, ratingAvg: 2, ratingCount: 1 });
    expect(await RatingModel.countDocuments({ idea: idea._id })).toBe(1);
  });

  it('averages across users', async () => {
    const { idea } = await seed();
    const [a, b, c] = [await createTestUser(), await createTestUser(), await createTestUser()];
    await put(idea._id, a.cookie, { value: 5 });
    const res = await put(idea._id, b.cookie, { value: 4 });
    expect(res.body).toMatchObject({ ratingAvg: 4.5, ratingCount: 2 });
    const detail = await request(app)
      .get(`/api/v1/ideas/${String(idea._id)}`)
      .set('Cookie', c.cookie);
    expect(detail.body).toMatchObject({ ratingAvg: 4.5, ratingCount: 2, myRating: null });
  });

  it('404s for pending, rejected and missing ideas', async () => {
    const { creator } = await seed();
    const pending = await createTestIdea({ creator: creator.user._id, status: 'pending' });
    const rejected = await createTestIdea({ creator: creator.user._id, status: 'rejected' });
    for (const id of [pending._id, rejected._id, new Types.ObjectId()]) {
      const res = await put(id, creator.cookie);
      expect(res.status).toBe(404);
      expect(errorOf(res).code).toBe('NOT_FOUND');
    }
    expect(await RatingModel.countDocuments()).toBe(0);
  });

  it('422s for bad values and a malformed id', async () => {
    const { creator, idea } = await seed();
    for (const body of [{ value: 0 }, { value: 6 }, { value: 3.5 }, { value: '4' }, {}]) {
      const res = await put(idea._id, creator.cookie, body);
      expect(res.status).toBe(422);
    }
    expect((await put('not-an-id', creator.cookie)).status).toBe(422);
    expect(await RatingModel.countDocuments()).toBe(0);
  });

  it('401s without a session', async () => {
    const { idea } = await seed();
    expect((await put(idea._id)).status).toBe(401);
  });
});

describe('DELETE /ideas/:id/rating', () => {
  it('removes it and recomputes', async () => {
    const { idea } = await seed();
    const [a, b] = [await createTestUser(), await createTestUser()];
    await put(idea._id, a.cookie, { value: 5 });
    await put(idea._id, b.cookie, { value: 3 });
    const res = await del(idea._id, b.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ratingAvg: 5, ratingCount: 1, myRating: null });
  });

  it('is idempotent', async () => {
    const { creator, idea } = await seed();
    const other = await createTestUser();
    await put(idea._id, other.cookie, { value: 3 });
    const first = await del(idea._id, creator.cookie);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ratingAvg: 3, ratingCount: 1 });
    await del(idea._id, other.cookie);
    const again = await del(idea._id, other.cookie);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ratingAvg: 0, ratingCount: 0, myRating: null });
  });

  it('401s without a session and 404s for non-approved ideas', async () => {
    const { creator, idea } = await seed();
    expect((await del(idea._id)).status).toBe(401);
    const pending = await createTestIdea({ creator: creator.user._id, status: 'pending' });
    expect((await del(pending._id, creator.cookie)).status).toBe(404);
  });
});
