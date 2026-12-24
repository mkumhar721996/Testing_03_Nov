import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  type RawBodyRequest,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { RunRequestGuard, safeEqual } from './run-request.guard';
import { TestRunService } from './test-run.service';

/** A branch name or commit sha; never something git could read as an option. */
const REF = /^[A-Za-z0-9_][A-Za-z0-9._/-]*$/;
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;
const STARTING_ACTIONS = ['opened', 'synchronize', 'reopened'];

interface PullRequestEvent {
  action?: string;
  number?: number;
  pull_request?: { head?: { sha?: string; repo?: { full_name?: string } | null } };
  repository?: { full_name?: string };
}

@Controller('test-runs')
export class TestRunsController {
  constructor(@Inject(TestRunService) private readonly service: TestRunService) {}

  @Post()
  @UseGuards(RunRequestGuard)
  async request(@Body() body: { ref?: string } | undefined, @Res({ passthrough: true }) res: { status(n: number): void }) {
    const ref = body?.ref ?? 'main';
    if (typeof ref !== 'string' || !REF.test(ref)) throw new BadRequestException('ref is not a valid branch or commit');
    const run = await this.service.start({ trigger: 'on_demand', ref });
    res.status(202);
    return { id: run.id, status: run.status };
  }

  // Declared before `:id` so the literal path is never read as an id.
  @Post('changes')
  async change(
    @Req() req: RawBodyRequest<{ headers: Record<string, string | undefined> }>,
    @Res({ passthrough: true }) res: { status(n: number): void },
  ) {
    const secret = process.env.TEST_RUN_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException('The change webhook is not configured');
    const raw = req.rawBody ?? Buffer.alloc(0);
    const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
    if (!safeEqual(req.headers['x-hub-signature-256'] ?? '', expected)) {
      throw new UnauthorizedException('Bad webhook signature');
    }
    let event: PullRequestEvent;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException('The payload is not JSON');
    }
    if (!event.action || !STARTING_ACTIONS.includes(event.action)) {
      res.status(200);
      return { ignored: event.action ?? null };
    }
    const sha = event.pull_request?.head?.sha;
    const repository = event.repository?.full_name;
    if (!sha || !REF.test(sha) || !repository || !REPOSITORY.test(repository) || typeof event.number !== 'number') {
      throw new BadRequestException('The pull request payload is incomplete');
    }
    // Only same-repository heads are trusted to run; a fork's code never executes on this host.
    if (event.pull_request?.head?.repo?.full_name !== repository) {
      res.status(200);
      return { ignored: 'untrusted_head' };
    }
    const run = await this.service.start({ trigger: 'change', ref: sha, changeId: String(event.number), repository });
    res.status(202);
    return { id: run.id, status: run.status };
  }

  @Get(':id')
  @UseGuards(RunRequestGuard)
  async status(@Param('id') id: string) {
    const run = await this.service.get(id);
    if (!run) throw new NotFoundException('No such run');
    const { status, startedAt, finishedAt, detail } = run;
    return { id: run.id, status, startedAt, finishedAt, detail };
  }
}
