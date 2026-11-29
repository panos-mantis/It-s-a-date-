import type { IdeaDTO } from '@itsadate/shared';
import type { AuthContext } from '../../types/auth.js';
import { ideasRepository } from '../ideas/ideas.repository.js';
import { ideasService } from '../ideas/ideas.service.js';
import { ratingsRepository } from './ratings.repository.js';

/** Stats are recomputed from the ratings, never incremented. */
async function refreshStats(ideaId: string): Promise<void> {
  await ideasRepository.setRatingStats(ideaId, await ratingsRepository.statsForIdea(ideaId));
}

export const ratingsService = {
  async set(ideaId: string, value: number, viewer: AuthContext): Promise<IdeaDTO> {
    await ideasService.getApproved(ideaId);
    await ratingsRepository.upsert(ideaId, viewer.userId, value);
    await refreshStats(ideaId);
    return ideasService.dtoFor(ideaId, viewer.userId);
  },

  async clear(ideaId: string, viewer: AuthContext): Promise<IdeaDTO> {
    await ideasService.getApproved(ideaId);
    await ratingsRepository.remove(ideaId, viewer.userId);
    await refreshStats(ideaId);
    return ideasService.dtoFor(ideaId, viewer.userId);
  },
};
