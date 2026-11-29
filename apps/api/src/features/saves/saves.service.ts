import type { IdeaDTO, Paginated } from '@itsadate/shared';
import type { AuthContext } from '../../types/auth.js';
import { toIdeaDTOs } from '../ideas/ideas.mapper.js';
import { ideasRepository } from '../ideas/ideas.repository.js';
import { ideasService } from '../ideas/ideas.service.js';
import { savesRepository } from './saves.repository.js';

/** The count is recomputed from the saves, never incremented. */
async function refreshCount(ideaId: string): Promise<void> {
  await ideasRepository.setSaveCount(ideaId, await savesRepository.countForIdea(ideaId));
}

export const savesService = {
  async save(ideaId: string, viewer: AuthContext): Promise<IdeaDTO> {
    await ideasService.getApproved(ideaId);
    await savesRepository.add(viewer.userId, ideaId);
    await refreshCount(ideaId);
    return ideasService.dtoFor(ideaId, viewer.userId);
  },

  async unsave(ideaId: string, viewer: AuthContext): Promise<IdeaDTO> {
    await ideasService.getApproved(ideaId);
    await savesRepository.remove(viewer.userId, ideaId);
    await refreshCount(ideaId);
    return ideasService.dtoFor(ideaId, viewer.userId);
  },

  async listSaved(
    page: { page: number; pageSize: number },
    viewer: AuthContext,
  ): Promise<Paginated<IdeaDTO>> {
    const { ideaIds, total } = await savesRepository.savedApprovedPage(
      viewer.userId,
      page.page,
      page.pageSize,
    );
    const found = await ideasRepository.findByIds(ideaIds);
    const byId = new Map(found.map((i) => [String(i._id), i]));
    const ordered = ideaIds.flatMap((id) => byId.get(id) ?? []);
    return { items: await toIdeaDTOs(ordered, viewer.userId), ...page, total };
  },
};
