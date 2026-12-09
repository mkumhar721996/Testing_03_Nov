import { describe, expect, it } from 'vitest';
import { PAYLINES, PAYTABLE_MILLI, SCATTER_PAYTABLE_MILLI, TOP_PAYING_SYMBOL, type Grid, type Symbol } from './spin.constants';
import { evaluateSpin, roundHalfUpCents } from './spin.evaluator';

// Scatter filler never pays on a line, so only the lines we set up can win. It does pay as a
// scatter, so tests on totals use `lineTotal`.
const quietGrid = (): Grid =>
  [0, 1, 2].map(() => [0, 1, 2, 3, 4].map((reel): Symbol => (reel % 2 === 0 ? 'S9' : 'S10')));
const lineTotal = (r: { totalWin: number; scatterWin: { win: number } | null }) =>
  r.totalWin - (r.scatterWin?.win ?? 0);

function gridWithLines(lines: Record<number, Symbol[]>): Grid {
  const grid: Grid = [0, 1, 2].map(() => Array<Symbol>(5).fill('SCATTER'));
  for (const [index, symbols] of Object.entries(lines)) {
    PAYLINES[Number(index)].forEach((row, reel) => {
      grid[row][reel] = symbols[reel];
    });
  }
  return grid;
}
const gridWithLine = (line: number, symbols: Symbol[]) => gridWithLines({ [line]: symbols });

describe('evaluateSpin', () => {
  it('pays three of a kind (AC1)', () => {
    const r = evaluateSpin(gridWithLine(0, ['S3', 'S3', 'S3', 'S5', 'S6']), 10);
    expect(r.wins).toEqual([{ payline: 1, symbol: 'S3', count: 3, win: PAYTABLE_MILLI.S3[3] / 1000, positions: [[1, 0], [1, 1], [1, 2]] }]);
  });

  it('pays each line its paytable multiple times 1 unit at bet 10 (AC2)', () => {
    const r = evaluateSpin(gridWithLine(3, ['S2', 'S2', 'S2', 'S5', 'S6']), 10);
    expect(r.stakePerLine).toBe(1);
    expect(r.wins[0].win).toBe(PAYTABLE_MILLI.S2[3] / 1000);
  });

  it('pays nothing for wild, wild, scatter (AC8)', () => {
    expect(
      evaluateSpin(gridWithLine(0, ['WILD', 'WILD', 'SCATTER', 'S5', 'S6']), 10).wins,
    ).toEqual([]);
  });

  it('pays nothing for three matching symbols off the paylines (AC9)', () => {
    const grid = quietGrid();
    grid[0][0] = 'S3';
    grid[1][1] = 'S3';
    grid[0][2] = 'S3';
    expect(PAYLINES.some((p) => p[0] === 0 && p[1] === 1 && p[2] === 0)).toBe(false);
    expect(evaluateSpin(grid, 10).totalWin).toBe(0);
  });

  it('pays four of a kind (AC2)', () => {
    expect(evaluateSpin(gridWithLine(0, ['S3', 'S3', 'S3', 'S3', 'S6']), 10).wins[0].win).toBe(
      PAYTABLE_MILLI.S3[4] / 1000,
    );
  });

  it('pays five of a kind (AC3) and only the five amount (AC16)', () => {
    const r = evaluateSpin(gridWithLine(0, ['S3', 'S3', 'S3', 'S3', 'S3']), 10);
    expect(r.wins).toHaveLength(1);
    expect(r.wins[0].count).toBe(5);
    expect(r.wins[0].win).toBe(PAYTABLE_MILLI.S3[5] / 1000);
  });

  it('pays nothing for two of a kind then a different symbol (AC4)', () => {
    expect(evaluateSpin(gridWithLine(0, ['S3', 'S3', 'S4', 'S5', 'S6']), 10).wins).toEqual([]);
  });

  it('lets a wild complete three of a kind (AC5)', () => {
    expect(evaluateSpin(gridWithLine(0, ['S3', 'S3', 'WILD', 'S5', 'S6']), 10).wins[0]).toMatchObject({
      symbol: 'S3',
      count: 3,
    });
  });

  it('pays two winning paylines and sums them (AC6)', () => {
    const r = evaluateSpin(
      gridWithLines({ 0: ['S3', 'S3', 'S3', 'S5', 'S6'], 1: ['S4', 'S4', 'S4', 'S4', 'S6'] }),
      10,
    );
    expect(r.wins.map((w) => w.payline)).toEqual([1, 2]);
    expect(lineTotal(r)).toBeCloseTo(r.wins[0].win + r.wins[1].win, 2);
  });

  it('rounds the total once, not per payline', () => {
    const line: Symbol[] = ['S10', 'S10', 'S10', 'S5', 'S6'];
    expect(PAYTABLE_MILLI.S10[3]).toBe(50);
    const r = evaluateSpin(gridWithLines({ 1: line, 2: line }), 1);
    expect(r.wins.map((w) => w.win)).toEqual([0.005, 0.005]);
    expect(lineTotal(r)).toBeCloseTo(0.01, 5);
  });

  it('pays five wilds as five of the top symbol (AC11)', () => {
    expect(evaluateSpin(gridWithLine(0, Array<Symbol>(5).fill('WILD')), 10).wins[0]).toMatchObject({
      symbol: TOP_PAYING_SYMBOL,
      count: 5,
      win: PAYTABLE_MILLI[TOP_PAYING_SYMBOL][5] / 1000,
    });
  });

  it('does not substitute a wild for scatter (AC12)', () => {
    expect(evaluateSpin(gridWithLine(0, ['SCATTER', 'SCATTER', 'WILD', 'S5', 'S6']), 10).wins).toEqual([]);
  });

  it('pays three scatters only as a scatter win, never on a line (AC13)', () => {
    const grid: Grid = [
      ['SCATTER', 'S1', 'S2', 'S3', 'S4'],
      ['S5', 'SCATTER', 'S6', 'S7', 'S8'],
      ['S9', 'S10', 'SCATTER', 'S1', 'S2'],
    ];
    const r = evaluateSpin(grid, 10);
    expect(r.wins).toEqual([]);
    expect(r.totalWin).toBe(r.scatterWin?.win);
  });

  it('stakes bet / 10 per payline (AC14)', () => {
    expect(evaluateSpin(gridWithLine(0, ['S3', 'S4', 'S5', 'S6', 'S7']), 10).stakePerLine).toBe(1);
  });

  it('pays nothing for a run on reels 2-4 only (AC17)', () => {
    expect(evaluateSpin(gridWithLine(0, ['S5', 'S3', 'S3', 'S3', 'S6']), 10).wins).toEqual([]);
  });

  it('takes the better reading of leading wilds', () => {
    const r = evaluateSpin(gridWithLine(0, ['WILD', 'WILD', 'WILD', 'S10', 'S6']), 10);
    expect(r.wins[0]).toMatchObject({ symbol: TOP_PAYING_SYMBOL, count: 3 });
  });
});

describe('payline numbering and positions (AC4)', () => {
  it('reports payline 10 as PAYLINES[9] with its winning cells', () => {
    const r = evaluateSpin(gridWithLine(9, Array<Symbol>(5).fill('S3')), 10);
    const win = r.wins.find((w) => w.payline === 10);
    expect(win?.positions).toEqual(PAYLINES[9].map((row, reel) => [row, reel]));
  });
});

describe('wild substitution (AC15)', () => {
  it('pays S3 WILD S3 S3 S4 as four S3', () => {
    const r = evaluateSpin(gridWithLine(0, ['S3', 'WILD', 'S3', 'S3', 'S4']), 10);
    expect(r.wins[0]).toMatchObject({ symbol: 'S3', count: 4 });
  });

  it('does not extend a run of scatter', () => {
    expect(evaluateSpin(gridWithLine(0, ['SCATTER', 'SCATTER', 'WILD', 'S5', 'S6']), 10).wins).toEqual([]);
  });
});

describe('scatter pay (AC16)', () => {
  const scatterGrid = (n: number): Grid => {
    const grid = quietGrid();
    [[0, 0], [2, 1], [0, 2], [2, 3], [0, 4]].slice(0, n).forEach(([r, c]) => {
      grid[r][c] = 'SCATTER';
    });
    return grid;
  };

  it('pays three scatters anywhere as a multiple of the total bet', () => {
    const r = evaluateSpin(scatterGrid(3), 10);
    expect(r.scatterWin).toMatchObject({ count: 3, win: (SCATTER_PAYTABLE_MILLI[3] / 1000) * 10 });
    expect(r.totalWin).toBeGreaterThan(0);
  });

  it('does not pay two scatters', () => {
    const r = evaluateSpin(scatterGrid(2), 10);
    expect(r.scatterWin).toBeNull();
    expect(r.totalWin).toBe(0);
  });

  it('adds the scatter win to a payline win in the total', () => {
    const grid = scatterGrid(3);
    grid[1][0] = 'S3';
    grid[1][1] = 'S3';
    grid[1][2] = 'S3';
    const r = evaluateSpin(grid, 10);
    expect(r.totalWin).toBeCloseTo(r.wins.reduce((a, w) => a + w.win, 0) + r.scatterWin!.win, 2);
  });
});

describe('roundHalfUpCents', () => {
  it('rounds 1.125 up to 1.13 (AC15)', () => {
    expect(roundHalfUpCents(112500)).toBe(1.13);
  });
});
