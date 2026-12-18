import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SIGNOFF_SPINS, simulateRtp } from './rtp.simulator';

const DEFAULT_SEED = 20260101;

const report = simulateRtp({
  spins: SIGNOFF_SPINS,
  seed: Number(process.env.RTP_SEED ?? DEFAULT_SEED),
});
const text = JSON.stringify(report, null, 2);
console.log(text);
writeFileSync(resolve(__dirname, '../../rtp-report.json'), `${text}\n`);
if (!report.signedOff) {
  console.error(
    report.valid
      ? `RTP ${report.returnPct.toFixed(4)}% is outside 95.90–96.10%`
      : `RTP run is not valid for sign-off: ${report.invalidReasons.join('; ')}`,
  );
  process.exit(1);
}
