import type {
  StockScreenerRequestParams,
  StockScreenerSortDirection,
  StockScreenerSortKey
} from '@/services/apiService';

export type StarterScreenGroup = 'Base' | 'Setups' | 'Momentum' | 'Risk' | 'Today' | 'Data health';

/**
 * `state` screens hold their members for days, so their result count works as a breadth
 * reading. `event` screens are built on single-day fields and turn over almost completely each
 * session. `diagnostic` screens inspect the data itself and skip the tradable floor.
 */
export type StarterScreenKind = 'state' | 'event' | 'diagnostic';

export type StarterScreenFilters = Omit<
  StockScreenerRequestParams,
  | 'q'
  | 'asOf'
  | 'as_of'
  | 'limit'
  | 'offset'
  | 'sort'
  | 'direction'
  | 'ranking_schema_name'
  | 'ranking_schema_version'
>;

export interface StarterScreen {
  id: string;
  name: string;
  group: StarterScreenGroup;
  kind: StarterScreenKind;
  /** What the screen keeps, in the Screens panel's "This screen" voice. */
  summary: string;
  /** How the screen is ordered, in the same voice. */
  sortSummary: string;
  filters: StarterScreenFilters;
  sort: StockScreenerSortKey;
  direction: StockScreenerSortDirection;
}

/**
 * Shared floor for every non-diagnostic screen. `volume` is a single day's share count, so
 * membership flickers at the margin; replace the volume leg with a 20-day average dollar volume
 * filter once the screener exposes one.
 */
export const TRADABLE_FLOOR = {
  min_close: 10,
  min_volume: 500_000,
  has_gold: true
} as const satisfies StarterScreenFilters;

export const STARTER_SCREENS: readonly StarterScreen[] = [
  {
    id: 'tradable-stocks',
    name: 'Tradable stocks',
    group: 'Base',
    kind: 'state',
    summary: '$10+, 500K+ shares, Gold data',
    sortSummary: 'Sorted by Volume, highest first',
    filters: { ...TRADABLE_FLOOR },
    sort: 'volume',
    direction: 'desc'
  },
  {
    id: 'tight-ranges',
    name: 'Tight ranges',
    group: 'Setups',
    kind: 'state',
    summary: 'Tradable stocks, uptrend, within 10% of 1-year high, range compressed',
    sortSummary: 'Sorted by Compression, tightest first',
    filters: {
      ...TRADABLE_FLOOR,
      above_sma_50: true,
      min_trend_50_200: 0.02,
      min_drawdown_1y: -0.1,
      max_compression_score: 0.35
    },
    sort: 'compression_score',
    direction: 'asc'
  },
  {
    id: 'near-highs',
    name: 'Near highs',
    group: 'Momentum',
    kind: 'state',
    summary: 'Tradable stocks, uptrend, within 5% of 1-year high',
    sortSummary: 'Sorted by Drawdown, closest to high first',
    filters: {
      ...TRADABLE_FLOOR,
      above_sma_50: true,
      min_trend_50_200: 0.02,
      min_drawdown_1y: -0.05
    },
    sort: 'drawdown_1y',
    direction: 'desc'
  },
  {
    id: 'breaking-down',
    name: 'Breaking down',
    group: 'Risk',
    kind: 'state',
    summary:
      'Tradable stocks, 50-day still above 200-day, lost the 50-day, down 5%+ on heavy volume',
    sortSummary: 'Sorted by 5-day return, lowest first',
    filters: {
      ...TRADABLE_FLOOR,
      above_sma_50: false,
      min_trend_50_200: 0,
      max_return_5d: -0.05,
      min_volume_pct_rank_252d: 0.8
    },
    sort: 'return_5d',
    direction: 'asc'
  },
  {
    id: 'volume-surge',
    name: 'Volume surge',
    group: 'Today',
    kind: 'event',
    summary: 'Today: tradable stocks with volume in the top 5% of their year',
    sortSummary: 'Sorted by Volume vs 20-day norm, highest first',
    filters: {
      ...TRADABLE_FLOOR,
      min_volume_pct_rank_252d: 0.95,
      min_volume_z_20d: 2
    },
    sort: 'volume_z_20d',
    direction: 'desc'
  },
  {
    id: 'missing-data',
    name: 'Missing data',
    group: 'Data health',
    kind: 'diagnostic',
    summary: 'All stocks with Silver data but no Gold data, 100K+ shares',
    sortSummary: 'Sorted by Volume, highest first',
    filters: {
      has_silver: true,
      has_gold: false,
      min_volume: 100_000
    },
    sort: 'volume',
    direction: 'desc'
  }
];

export function findStarterScreen(id: string): StarterScreen | undefined {
  return STARTER_SCREENS.find((screen) => screen.id === id);
}

/** Filters plus ordering, ready to spread into a screener request or a saved-screen workspace. */
export function starterScreenRequestParams(screen: StarterScreen): StockScreenerRequestParams {
  return { ...screen.filters, sort: screen.sort, direction: screen.direction };
}
