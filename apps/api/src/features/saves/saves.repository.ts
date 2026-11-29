import { Types } from 'mongoose';
import { SaveModel } from '../../models/save.js';

const DUPLICATE_KEY = 11000;

export const savesRepository = {
  /** Which of the given ideas the user has saved. */
  async savedIdeaIds(userId: string, ideaIds: string[]): Promise<Set<string>> {
    if (ideaIds.length === 0) return new Set();
    const rows = await SaveModel.find({ user: userId, idea: { $in: ideaIds } }).exec();
    return new Set(rows.map((s) => String(s.idea)));
  },

  countForIdea(ideaId: string): Promise<number> {
    return SaveModel.countDocuments({ idea: ideaId }).exec();
  },

  /** Idempotent. A parallel insert that loses the race (E11000) still counts as saved. */
  async add(userId: string, ideaId: string): Promise<void> {
    try {
      await SaveModel.updateOne(
        { user: userId, idea: ideaId },
        { $setOnInsert: { user: userId, idea: ideaId, createdAt: new Date() } },
        { upsert: true },
      ).exec();
    } catch (err) {
      if ((err as { code?: number }).code !== DUPLICATE_KEY) throw err;
    }
  },

  async remove(userId: string, ideaId: string): Promise<void> {
    await SaveModel.deleteOne({ user: userId, idea: ideaId }).exec();
  },

  /** The user's saves whose idea still exists and is approved, newest save first. */
  async savedApprovedPage(
    userId: string,
    page: number,
    pageSize: number,
  ): Promise<{ ideaIds: string[]; total: number }> {
    const [result] = await SaveModel.aggregate<{
      items: { idea: Types.ObjectId }[];
      count: { n: number }[];
    }>([
      // Match and sort first, so the { user, createdAt, _id } index serves both.
      { $match: { user: new Types.ObjectId(userId) } },
      { $sort: { createdAt: -1, _id: -1 } },
      // Only the status is needed from each idea, not the whole document.
      {
        $lookup: {
          from: 'ideas',
          localField: 'idea',
          foreignField: '_id',
          pipeline: [{ $project: { status: 1 } }],
          as: 'doc',
        },
      },
      { $match: { 'doc.status': 'approved' } },
      {
        $facet: {
          items: [
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
            { $project: { idea: 1 } },
          ],
          count: [{ $count: 'n' }],
        },
      },
    ]).exec();
    return {
      ideaIds: (result?.items ?? []).map((s) => String(s.idea)),
      total: result?.count[0]?.n ?? 0,
    };
  },

  async deleteForIdea(ideaId: string): Promise<void> {
    await SaveModel.deleteMany({ idea: ideaId }).exec();
  },
};
