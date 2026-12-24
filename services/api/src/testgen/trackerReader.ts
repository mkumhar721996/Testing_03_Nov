import ExcelJS from 'exceljs';
import type { TrackerCriterion } from './types';

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('').trim();
    if ('text' in v) return String(v.text).trim();
    if ('result' in v) return String(v.result ?? '').trim();
  }
  return String(v).trim();
}

function table(wb: ExcelJS.Workbook, sheet: string, headers: string[]): Record<string, string>[] {
  const ws = wb.getWorksheet(sheet);
  if (!ws) throw new Error(`Tracker is missing the "${sheet}" sheet`);
  const names = (ws.getRow(1).values as ExcelJS.CellValue[]).map(cellText);
  for (const h of headers) {
    if (!names.includes(h)) throw new Error(`Tracker sheet "${sheet}" is missing the "${h}" column`);
  }
  const rows: Record<string, string>[] = [];
  ws.eachRow((row, i) => {
    if (i === 1) return;
    const out: Record<string, string> = {};
    names.forEach((n, col) => {
      if (n) out[n] = cellText(row.getCell(col).value);
    });
    rows.push(out);
  });
  return rows;
}

/** A criterion is approved only when its story is marked Approved AND names the approving manager. */
export async function readTracker(path: string): Promise<TrackerCriterion[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const stories = new Map(
    table(wb, 'Stories', ['Story ID', 'Title', 'Approval Status', 'Approved By']).map((r) => [r['Story ID'], r]),
  );
  return table(wb, 'Criteria', ['Story ID', 'Criterion #', 'Criterion'])
    .filter((r) => r['Story ID'] !== '')
    .map((r) => {
      const story = stories.get(r['Story ID']);
      return {
        storyId: r['Story ID'],
        storyTitle: story?.['Title'] ?? '',
        number: Number(r['Criterion #']),
        text: r['Criterion'],
        approved: !!story && story['Approval Status'].toLowerCase() === 'approved' && story['Approved By'] !== '',
      };
    });
}
