import { describe, expect, it } from 'vitest';

import {
  STARTER_SCREENS,
  TRADABLE_FLOOR,
  findStarterScreen,
  starterScreenRequestParams
} from '@/features/stocks/lib/starterScreens';

const RANGE_FIELD = /^(min|max)_(.+)$/;

describe('starter screens', () => {
  it('ships the six agreed screens, one per group', () => {
    expect(STARTER_SCREENS.map((screen) => screen.name)).toEqual([
      'Tradable stocks',
      'Tight ranges',
      'Near highs',
      'Breaking down',
      'Volume surge',
      'Missing data'
    ]);
    expect(new Set(STARTER_SCREENS.map((screen) => screen.id)).size).toBe(STARTER_SCREENS.length);
    expect(new Set(STARTER_SCREENS.map((screen) => screen.group)).size).toBe(
      STARTER_SCREENS.length
    );
  });

  it('applies the tradable floor to every screen except diagnostics', () => {
    for (const screen of STARTER_SCREENS) {
      if (screen.kind === 'diagnostic') {
        expect(screen.filters).not.toMatchObject(TRADABLE_FLOOR);
      } else {
        expect(screen.filters).toMatchObject(TRADABLE_FLOOR);
      }
    }
  });

  it('never sets a minimum above its matching maximum', () => {
    for (const screen of STARTER_SCREENS) {
      const filters = screen.filters as Record<string, unknown>;
      for (const [key, value] of Object.entries(filters)) {
        const match = RANGE_FIELD.exec(key);
        if (!match || match[1] !== 'min') {
          continue;
        }
        const upper = filters[`max_${match[2]}`];
        if (typeof value === 'number' && typeof upper === 'number') {
          expect(value, `${screen.id} ${match[2]}`).toBeLessThanOrEqual(upper);
        }
      }
    }
  });

  it('keeps single-day screens labelled as events', () => {
    const singleDayFields = ['return_1d', 'gap_atr', 'volume_z_20d'];
    for (const screen of STARTER_SCREENS) {
      const usesSingleDayField = Object.keys(screen.filters).some((key) =>
        singleDayFields.some((field) => key.endsWith(field))
      );
      if (usesSingleDayField) {
        expect(screen.kind, screen.id).toBe('event');
        expect(screen.summary.startsWith('Today:'), screen.id).toBe(true);
      }
    }
  });

  it('builds request params from filters and ordering', () => {
    const tightRanges = findStarterScreen('tight-ranges');
    expect(tightRanges).toBeDefined();
    expect(starterScreenRequestParams(tightRanges!)).toEqual({
      min_close: 10,
      min_volume: 500_000,
      has_gold: true,
      above_sma_50: true,
      min_trend_50_200: 0.02,
      min_drawdown_1y: -0.1,
      max_compression_score: 0.35,
      sort: 'compression_score',
      direction: 'asc'
    });
  });

  it('returns undefined for an unknown screen id', () => {
    expect(findStarterScreen('does-not-exist')).toBeUndefined();
  });
});
