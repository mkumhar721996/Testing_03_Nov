import type { ActivityFigures, ActivityReportRepository } from './activity-report.repository';

/** Records each call and returns fixed figures (all zero unless set). */
export class FakeActivityReportRepository implements ActivityReportRepository {
  calls: { operatorId: string; fromDay: string; toDay: string }[] = [];
  figures: ActivityFigures = { spins: 0, winsAmount: 0, winningSpins: 0, activePlayers: 0, jackpotHits: 0 };

  async activity(operatorId: string, fromDay: string, toDay: string): Promise<ActivityFigures> {
    this.calls.push({ operatorId, fromDay, toDay });
    return this.figures;
  }
}
