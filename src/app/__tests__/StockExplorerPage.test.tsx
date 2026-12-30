import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { StockExplorerPage } from '@/features/stocks/StockExplorerPage';
import { DataService } from '@/services/DataService';
import { rankingApi } from '@/services/rankingApi';
import { renderWithProviders } from '@/test/utils';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock
  };
});

vi.mock('@/services/DataService', () => ({
  DataService: {
    getStockScreener: vi.fn()
  }
}));

vi.mock('@/services/rankingApi', () => ({
  rankingApi: {
    listRankingSchemas: vi.fn()
  }
}));

const firstPageRows = [
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    sector: 'Technology',
    industry: 'Consumer Electronics',
    country: 'US',
    isOptionable: true,
    close: 182.31,
    return1d: 0.011,
    return5d: 0.028,
    vol20d: 0.24,
    drawdown1y: -0.08,
    atr14d: 4.2,
    volume: 1300000,
    trend50_200: 0.12,
    aboveSma50: 1,
    compressionScore: 0.22,
    volumePctRank252d: 0.88,
    hasSilver: 1,
    hasGold: 1,
    rankingRank: 2,
    rankingOverallScore: 0.82,
    rankingComponents: [
      { name: 'Momentum', score: 0.91 },
      { name: 'Liquidity', score: 0.73 }
    ]
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    sector: 'Technology',
    industry: 'Software',
    country: 'US',
    isOptionable: true,
    close: 421.03,
    return1d: -0.004,
    return5d: 0.012,
    vol20d: 0.18,
    drawdown1y: -0.05,
    atr14d: 5.3,
    volume: 990000,
    trend50_200: 0.06,
    aboveSma50: 0,
    compressionScore: 0.35,
    volumePctRank252d: 0.63,
    hasSilver: 1,
    hasGold: 1,
    rankingRank: 1,
    rankingOverallScore: 0.91,
    rankingComponents: [
      { name: 'Momentum', score: 0.88 },
      { name: 'Liquidity', score: 0.94 }
    ]
  }
];

const secondPageRows = [
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    sector: 'Technology',
    industry: 'Semiconductors',
    country: 'US',
    isOptionable: true,
    close: 911.12,
    return1d: 0.02,
    return5d: 0.06,
    vol20d: 0.3,
    drawdown1y: -0.12,
    atr14d: 12.1,
    volume: 870000,
    trend50_200: 0.22,
    aboveSma50: 1,
    compressionScore: 0.4,
    volumePctRank252d: 0.91,
    hasSilver: 1,
    hasGold: 1,
    rankingRank: 3,
    rankingOverallScore: 0.79,
    rankingComponents: [
      { name: 'Momentum', score: 0.86 },
      { name: 'Liquidity', score: 0.72 }
    ]
  }
];

function withoutRanking(rows: typeof firstPageRows) {
  return rows.map(
    ({
      rankingRank: _rankingRank,
      rankingOverallScore: _rankingOverallScore,
      rankingComponents: _rankingComponents,
      ...row
    }) => row
  );
}

describe('StockExplorerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigateMock.mockReset();
    vi.mocked(rankingApi.listRankingSchemas).mockResolvedValue([
      {
        name: 'quality_momentum',
        description: 'Quality and momentum',
        version: 2,
        updated_at: '2026-04-18T14:30:00Z'
      }
    ]);
    vi.mocked(DataService.getStockScreener).mockImplementation(async (params = {}) => {
      const offset = params.offset ?? 0;
      const rankedRows = offset === 0 ? firstPageRows : secondPageRows;
      const rows = params.ranking_schema_name ? rankedRows : withoutRanking(rankedRows);
      return {
        asOf: '2026-04-18',
        total: 3,
        limit: params.limit ?? 250,
        offset,
        rows,
        summary: {
          universeCount: 3,
          totalResultCount: 3,
          returnedCount: rows.length,
          coverage: {
            total: 3,
            withSilver: 3,
            withGold: 3,
            missingSilver: 0,
            missingGold: 0
          }
        },
        facets: {
          sectors: [{ value: 'Technology', count: 3 }],
          industries: [{ value: 'Software', count: 1 }],
          countries: [{ value: 'US', count: 3 }]
        },
        ranking: params.ranking_schema_name
          ? {
              schemaName: String(params.ranking_schema_name),
              schemaVersion: Number(params.ranking_schema_version ?? 1),
              componentNames: ['Momentum', 'Liquidity']
            }
          : null
      };
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the initial stock snapshot', async () => {
    renderWithProviders(<StockExplorerPage />);

    expect((await screen.findAllByText('Apple Inc.')).length).toBeGreaterThan(0);
    expect(screen.getByText('Microsoft Corp.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /quality_momentum/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        q: undefined,
        limit: 250,
        offset: 0,
        asOf: undefined,
        sort: 'ranking_score',
        direction: 'desc',
        ranking_schema_name: 'quality_momentum',
        ranking_schema_version: 2
      });
    });
    expect(screen.getByRole('columnheader', { name: /Rank/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Overall/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Momentum/i })).toBeInTheDocument();
  });

  it('toggles sort direction when a sortable column is selected twice', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');
    vi.mocked(DataService.getStockScreener).mockClear();

    await user.click(screen.getByRole('button', { name: /Close/i }));

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        sort: 'close',
        direction: 'desc'
      });
    });

    vi.mocked(DataService.getStockScreener).mockClear();
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        sort: 'close',
        direction: 'asc'
      });
    });
  });

  it('selects a ranking schema as server-side ranking params', async () => {
    const user = userEvent.setup();
    vi.mocked(rankingApi.listRankingSchemas).mockResolvedValue([
      {
        name: 'quality_momentum',
        description: 'Quality and momentum',
        version: 2,
        updated_at: '2026-04-18T14:30:00Z'
      },
      {
        name: 'defensive_value',
        description: 'Defensive value',
        version: 4,
        updated_at: '2026-04-18T14:30:00Z'
      }
    ]);

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');
    vi.mocked(DataService.getStockScreener).mockClear();

    await user.click(screen.getByRole('button', { name: /defensive_value/i }));

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        sort: 'ranking_score',
        direction: 'desc',
        ranking_schema_name: 'defensive_value',
        ranking_schema_version: 4
      });
    });
  });

  it('falls back to a non-ranking screener when no schemas exist', async () => {
    vi.mocked(rankingApi.listRankingSchemas).mockResolvedValue([]);

    renderWithProviders(<StockExplorerPage />);

    expect((await screen.findAllByText('Apple Inc.')).length).toBeGreaterThan(0);
    expect(screen.getByText('No ranking schemas')).toBeInTheDocument();
    expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
      sort: 'return_5d',
      direction: 'desc'
    });
    expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).not.toHaveProperty(
      'ranking_schema_name'
    );
  });

  it('debounces search input before refetching', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');
    vi.mocked(DataService.getStockScreener).mockClear();

    await user.type(screen.getByPlaceholderText('Search symbol or name...'), 'AAPL');

    await waitFor(
      () => {
        expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
          q: 'AAPL'
        });
      },
      { timeout: 2000 }
    );
  });

  it('applies a starter screen as filters and ordering', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');
    vi.mocked(DataService.getStockScreener).mockClear();

    const tightRanges = screen.getByRole('button', { name: /Tight ranges/i });
    await user.click(tightRanges);

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        min_close: 10,
        min_volume: 500000,
        has_gold: true,
        above_sma_50: true,
        min_trend_50_200: 0.02,
        min_drawdown_1y: -0.1,
        max_compression_score: 0.35,
        sort: 'compression_score',
        direction: 'asc'
      });
    });
    expect(tightRanges).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('active-screen-summary')).toHaveTextContent(
      'Tight ranges: Tradable stocks, uptrend, within 10% of 1-year high, range compressed | Sorted by Compression, tightest first'
    );
  });

  it('layers manual filters on a starter screen and marks it edited', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');

    await user.click(screen.getByRole('button', { name: /Near highs/i }));
    await user.type(screen.getByLabelText('Sector filter'), 'Technology');

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        min_close: 10,
        min_drawdown_1y: -0.05,
        sectors: 'Technology',
        sort: 'drawdown_1y',
        direction: 'desc'
      });
    });
    expect(screen.getByTestId('active-screen-summary')).toHaveTextContent('Near highs (edited)');
  });

  it('drops a starter screen when it is clicked again or filters are reset', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);
    await screen.findAllByText('Apple Inc.');

    const missingData = screen.getByRole('button', { name: /Missing data/i });
    await user.click(missingData);
    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        has_silver: true,
        has_gold: false,
        min_volume: 100000
      });
    });
    expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).not.toHaveProperty(
      'min_close'
    );

    await user.click(missingData);
    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).not.toHaveProperty(
        'has_gold'
      );
    });
    expect(missingData).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('active-screen-summary')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Volume surge/i }));
    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        min_volume_z_20d: 2
      });
    });
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      const params = vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0];
      expect(params).not.toHaveProperty('min_volume_z_20d');
      expect(params).toMatchObject({ sort: 'ranking_score', direction: 'desc' });
    });
  });

  it('fetches the next page when the user requests more rows', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);

    await screen.findAllByText('Apple Inc.');
    await user.click(screen.getByRole('button', { name: 'Load More' }));

    await waitFor(() => {
      expect(vi.mocked(DataService.getStockScreener).mock.calls.at(-1)?.[0]).toMatchObject({
        offset: 2
      });
    });
    expect(await screen.findByText('NVIDIA Corp.')).toBeInTheDocument();
  });

  it('opens the stock detail route from the table', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StockExplorerPage />);

    await screen.findAllByText('Apple Inc.');
    await user.click(screen.getByRole('button', { name: 'Open AAPL' }));

    expect(navigateMock).toHaveBeenCalledWith('/stock-detail/AAPL');
  });

  it('resizes blotter columns with keyboard and pointer controls', async () => {
    renderWithProviders(<StockExplorerPage />);

    await screen.findAllByText('Apple Inc.');

    const nameResizer = screen.getByRole('separator', { name: 'Resize Name column' });
    const sectorResizer = screen.getByRole('separator', { name: 'Resize Sector column' });
    const table = screen.getByTestId('stock-screener-table');
    const nameColumn = table.querySelector('col[data-column-id="name"]');
    const sectorColumn = table.querySelector('col[data-column-id="sector"]');

    expect(nameResizer).toHaveAttribute('aria-valuenow', '230');
    expect(nameColumn).toHaveStyle({ width: '230px' });

    fireEvent.keyDown(nameResizer, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(nameResizer).toHaveAttribute('aria-valuenow', '242');
    });
    expect(nameColumn).toHaveStyle({ width: '242px' });

    fireEvent.pointerDown(sectorResizer, { button: 0, clientX: 100 });
    fireEvent.pointerMove(window, { clientX: 135 });
    fireEvent.pointerUp(window);

    await waitFor(() => {
      expect(sectorResizer).toHaveAttribute('aria-valuenow', '185');
    });
    expect(sectorColumn).toHaveStyle({ width: '185px' });
  });
});
