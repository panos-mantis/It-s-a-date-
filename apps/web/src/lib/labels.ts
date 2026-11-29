import { BUDGET_LABELS, DURATION_LABELS, type IdeaDTO, type PlaceType } from '@itsadate/shared';

export const PLACE_TYPE_LABELS: Record<PlaceType, string> = {
  none: 'No place needed',
  restaurant: 'Restaurant',
  sushi: 'Sushi',
  cafe: 'Cafe',
  bar: 'Bar',
  park: 'Park',
  viewpoint: 'Viewpoint',
  museum: 'Museum',
  cinema: 'Cinema',
  theatre: 'Theatre',
  climbing_gym: 'Climbing gym',
  bowling: 'Bowling',
  escape_room: 'Escape room',
  spa: 'Spa',
  beach: 'Beach',
};

/** "$$ · Half day", "$$", "Half day", or null when neither is set. */
export function ideaMeta(idea: Pick<IdeaDTO, 'budget' | 'duration'>): string | null {
  const parts = [
    idea.budget === null ? null : BUDGET_LABELS[idea.budget],
    idea.duration === null ? null : DURATION_LABELS[idea.duration],
  ].filter((p): p is string => p !== null);
  return parts.length ? parts.join(' · ') : null;
}

/** Plural place-type names for headings ("Viewpoints near you"). */
export const PLACE_TYPE_PLURALS: Record<Exclude<PlaceType, 'none'>, string> = {
  restaurant: 'Restaurants',
  sushi: 'Sushi',
  cafe: 'Cafes',
  bar: 'Bars',
  park: 'Parks',
  viewpoint: 'Viewpoints',
  museum: 'Museums',
  cinema: 'Cinemas',
  theatre: 'Theatres',
  climbing_gym: 'Climbing gyms',
  bowling: 'Bowling alleys',
  escape_room: 'Escape rooms',
  spa: 'Spas',
  beach: 'Beaches',
};

/** "850 m" below 1 km, then one decimal: "1.2 km". 999.6 m rounds up to "1.0 km". */
export function formatDistance(m: number): string {
  if (m < 999.5) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
