import { describe, expect, it } from 'vitest';
import { PLACE_TYPES } from '@itsadate/shared';
import { PLACE_TYPE_LABELS, PLACE_TYPE_PLURALS, formatDistance, ideaMeta } from './labels';

describe('labels', () => {
  it('ideaMeta joins budget and duration', () =>
    expect(ideaMeta({ budget: 2, duration: 'half-day' })).toBe('$$ · Half day'));
  it('ideaMeta with one part', () => {
    expect(ideaMeta({ budget: 2, duration: null })).toBe('$$');
    expect(ideaMeta({ budget: null, duration: 'half-day' })).toBe('Half day');
  });
  it('ideaMeta is null when both are null', () =>
    expect(ideaMeta({ budget: null, duration: null })).toBeNull());
  it('labels every place type', () => {
    for (const p of PLACE_TYPES) expect(PLACE_TYPE_LABELS[p]).toBeTruthy();
    expect(PLACE_TYPE_LABELS.climbing_gym).toBe('Climbing gym');
    expect(PLACE_TYPE_LABELS.none).toBe('No place needed');
  });

  it('plurals cover every place type except none', () => {
    for (const p of PLACE_TYPES) {
      if (p === 'none') continue;
      expect(PLACE_TYPE_PLURALS[p]).toBeTruthy();
    }
    expect(PLACE_TYPE_PLURALS.climbing_gym).toBe('Climbing gyms');
    expect(PLACE_TYPE_PLURALS.sushi).toBe('Sushi');
    expect(PLACE_TYPE_PLURALS.bowling).toBe('Bowling alleys');
  });

  it.each([
    [0, '0 m'],
    [850, '850 m'],
    [999.6, '1.0 km'],
    [1000, '1.0 km'],
    [1234, '1.2 km'],
  ])('formatDistance(%s) is %s', (m, expected) => expect(formatDistance(m)).toBe(expected));
});
