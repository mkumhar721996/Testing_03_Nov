import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SIGNOFF_SPINS, simulateRtp } from './rtp.simulator';

const DEFAULT_SEED = 20260101;

const seed = Number(process.env.RTP_SEED ?? DEFAULT_SEED);
if (process.env.RTP_SEED === '' || !Number.isInteger(seed)) {
  console.error(`RTP_SEED must be an integer, got "${process.env.RTP_SEED}"`);
  process.exit(1);
}
const report = simulateRtp({ spins: SIGNOFF_SPINS, seed });
const text = JSON.stringify(report, null, 2);
console.log(text);
// test-results/ is already gitignored, so the report needs no ignore rule of its own.
const outDir = resolve(__dirname, '../../test-results');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'rtp-report.json'), `${text}\n`);
if (!report.signedOff) {
  console.error(
    report.valid
      ? `RTP ${report.returnPct.toFixed(4)}% is outside 95.90–96.10%`
      : `RTP run is not valid for sign-off: ${report.invalidReasons.join('; ')}`,
  );
  process.exit(1);
}
