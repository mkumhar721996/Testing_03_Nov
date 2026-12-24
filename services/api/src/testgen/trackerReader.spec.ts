import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { readTracker } from './trackerReader';

async function fixture(opts: {
  stories?: (string | number)[][];
  criteria?: (string | number)[][];
  skipCriteria?: boolean;
}): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const stories = wb.addWorksheet('Stories');
  stories.addRow(['Story ID', 'Title', 'Approval Status', 'Approved By']);
  (opts.stories ?? []).forEach((r) => stories.addRow(r));
  if (!opts.skipCriteria) {
    const criteria = wb.addWorksheet('Criteria');
    criteria.addRow(['Story ID', 'Criterion #', 'Criterion']);
    (opts.criteria ?? []).forEach((r) => criteria.addRow(r));
  }
  const path = join(mkdtempSync(join(tmpdir(), 'tracker-')), 'tracker.xlsx');
  await wb.xlsx.writeFile(path);
  return path;
}

describe('readTracker', () => {
  it('returns the criteria of a manager-approved story as approved (AC8)', async () => {
    const rows = await readTracker(
      await fixture({
        stories: [['S-1', 'Login', 'Approved', 'Maria']],
        criteria: [
          ['S-1', 1, 'text A'],
          ['S-1', 2, 'text B'],
        ],
      }),
    );
    expect(rows.filter((r) => r.approved).map((r) => r.number)).toEqual([1, 2]);
    expect(rows[0]).toMatchObject({ storyId: 'S-1', storyTitle: 'Login', text: 'text A' });
  });

  it('treats the status case-insensitively', async () => {
    const rows = await readTracker(
      await fixture({ stories: [['S-1', 'Login', ' approved ', 'Maria']], criteria: [['S-1', 1, 't']] }),
    );
    expect(rows[0].approved).toBe(true);
  });

  it('does not approve a draft story or one with no approver (AC9)', async () => {
    const rows = await readTracker(
      await fixture({
        stories: [
          ['S-9', 'Draft', 'Draft', ''],
          ['S-8', 'NoApprover', 'Approved', ''],
        ],
        criteria: [
          ['S-9', 1, 't'],
          ['S-8', 1, 't'],
        ],
      }),
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => !r.approved)).toBe(true);
  });

  it('names a missing sheet in the error', async () => {
    await expect(readTracker(await fixture({ skipCriteria: true }))).rejects.toThrow(/Criteria/);
  });
});
