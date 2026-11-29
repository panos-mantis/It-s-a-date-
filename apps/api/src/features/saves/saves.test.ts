import { Types } from 'mongoose';
import request from 'supertest';
import type { IdeaDTO, Paginated } from '@itsadate/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { IdeaModel } from '../../models/idea.js';
import { SaveModel } from '../../models/save.js';
import { createTestUser } from '../../test/auth.js';
import { useTestDb } from '../../test/db.js';
import { testEnv } from '../../test/env.js';
import { createTestIdea } from '../../test/factories.js';
import { errorOf } from '../../test/http.js';

useTestDb();

const app = createApp({ env: testEnv() });
const url = (id: string | Types.ObjectId) => `/api/v1/ideas/${String(id)}/save`;
const put = (id: string | Types.ObjectId, cookie?: string) => {
  const r = request(app).put(url(id));
  if (cookie) void r.set('Cookie', cookie);
  return r;
};
const del = (id: string | Types.ObjectId, cookie?: string) => {
  const r = request(app).delete(url(id));
  if (cookie) void r.set('Cookie', cookie);
  return r;
};
const listSaved = (cookie?: string, query = '') => {
  const r = request(app).get(`/api/v1/me/saved${query}`);
  if (cookie) void r.set('Cookie', cookie);
  return r;
};

async function seed() {
  const creator = await createTestUser();
  const idea = await createTestIdea({ creator: creator.user._id });
  return { creator, idea };
}

describe('PUT /ideas/:id/save', () => {
  it('saves and counts', async () => {
    const { creator, idea } = await seed();
    const res = await put(idea._id, creator.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ saved: true, saveCount: 1 });
  });

  it('is idempotent', async () => {
    const { creator, idea } = await seed();
    await put(idea._id, creator.cookie);
    const res = await put(idea._id, creator.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ saved: true, saveCount: 1 });
    expect(await SaveModel.countDocuments({ idea: idea._id })).toBe(1);
  });

  it('survives a parallel double tap', async () => {
    const { creator, idea } = await seed();
    const [a, b] = await Promise.all([
      put(idea._id, creator.cookie),
      put(idea._id, creator.cookie),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await SaveModel.countDocuments({ idea: idea._id })).toBe(1);
    expect((await IdeaModel.findById(idea._id).exec())?.saveCount).toBe(1);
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
    expect(await SaveModel.countDocuments()).toBe(0);
  });

  it('401s without a session', async () => {
    const { idea } = await seed();
    expect((await put(idea._id)).status).toBe(401);
  });

  it('422s for a malformed id', async () => {
    const { creator } = await seed();
    expect((await put('not-an-id', creator.cookie)).status).toBe(422);
  });
});

describe('DELETE /ideas/:id/save', () => {
  it('unsaves and counts', async () => {
    const { idea } = await seed();
    const [a, b] = [await createTestUser(), await createTestUser()];
    await put(idea._id, a.cookie);
    await put(idea._id, b.cookie);
    const res = await del(idea._id, b.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ saved: false, saveCount: 1 });
  });

  it('is idempotent', async () => {
    const { creator, idea } = await seed();
    const res = await del(idea._id, creator.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ saved: false, saveCount: 0 });
  });

  it('401s without a session and 404s for non-approved ideas', async () => {
    const { creator, idea } = await seed();
    expect((await del(idea._id)).status).toBe(401);
    const pending = await createTestIdea({ creator: creator.user._id, status: 'pending' });
    expect((await del(pending._id, creator.cookie)).status).toBe(404);
  });
});

describe('GET /me/saved', () => {
  it('lists newest save first', async () => {
    const { creator, idea: a } = await seed();
    const b = await createTestIdea({ creator: creator.user._id });
    await put(a._id, creator.cookie);
    await put(b._id, creator.cookie);
    const res = await listSaved(creator.cookie);
    const body = res.body as Paginated<IdeaDTO>;
    expect(res.status).toBe(200);
    expect(body.items.map((i) => i.id)).toEqual([String(b._id), String(a._id)]);
    expect(body.items.every((i) => i.saved)).toBe(true);
    expect(body).toMatchObject({ page: 1, total: 2 });
  });

  it('skips ideas that are gone or no longer approved', async () => {
    const { creator, idea: a } = await seed();
    const b = await createTestIdea({ creator: creator.user._id });
    const c = await createTestIdea({ creator: creator.user._id });
    for (const i of [a, b, c]) await put(i._id, creator.cookie);
    await IdeaModel.updateOne({ _id: b._id }, { status: 'rejected' }).exec();
    await IdeaModel.deleteOne({ _id: c._id }).exec();
    const body = (await listSaved(creator.cookie)).body as Paginated<IdeaDTO>;
    expect(body.total).toBe(1);
    expect(body.items.map((i) => i.id)).toEqual([String(a._id)]);
  });

  it('paginates', async () => {
    const { creator, idea: a } = await seed();
    const b = await createTestIdea({ creator: creator.user._id });
    const c = await createTestIdea({ creator: creator.user._id });
    for (const i of [a, b, c]) await put(i._id, creator.cookie);
    const p1 = (await listSaved(creator.cookie, '?page=1&pageSize=2')).body as Paginated<IdeaDTO>;
    const p2 = (await listSaved(creator.cookie, '?page=2&pageSize=2')).body as Paginated<IdeaDTO>;
    expect(p1.items).toHaveLength(2);
    expect(p2.items).toHaveLength(1);
    expect([p1.total, p2.total]).toEqual([3, 3]);
    expect(p2.items[0]!.id).toBe(String(a._id));
  });

  it("only returns the caller's saves", async () => {
    const { creator, idea } = await seed();
    const other = await createTestUser();
    await put(idea._id, creator.cookie);
    const body = (await listSaved(other.cookie)).body as Paginated<IdeaDTO>;
    expect(body).toMatchObject({ items: [], total: 0 });
  });

  it('401s without a session', async () => {
    expect((await listSaved()).status).toBe(401);
  });

  it('422s for pageSize=100', async () => {
    const { creator } = await seed();
    expect((await listSaved(creator.cookie, '?pageSize=100')).status).toBe(422);
  });
});
