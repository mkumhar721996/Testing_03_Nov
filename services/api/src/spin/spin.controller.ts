import { BadRequestException, Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { assertGuestId } from '../player/guest-id';
import {
  SpinService,
  type HistoryRow,
  type SpinConfig,
  type SpinOutcome,
} from './spin.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only `bet` and `spinId` are read; any other property (e.g. a client grid) is ignored. */
export interface SpinBody {
  bet: number;
  spinId: string;
}

function assertSpinId(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new BadRequestException('spinId must be a UUID');
  }
  return value;
}

@Controller('spin')
export class SpinController {
  constructor(private readonly spins: SpinService) {}

  @Post()
  async spin(
    @Headers('x-guest-id') guestId: string | undefined,
    @Body() body: SpinBody,
  ): Promise<SpinOutcome> {
    const playerId = assertGuestId(guestId);
    return this.spins.spin(playerId, body?.bet, assertSpinId(body?.spinId));
  }

  @Get('config')
  async config(@Headers('x-guest-id') guestId: string | undefined): Promise<SpinConfig> {
    return this.spins.config(assertGuestId(guestId));
  }

  @Get('history')
  async history(@Headers('x-guest-id') guestId: string | undefined): Promise<HistoryRow[]> {
    return this.spins.history(assertGuestId(guestId));
  }

  @Get(':id')
  async find(
    @Headers('x-guest-id') guestId: string | undefined,
    @Param('id') id: string,
  ): Promise<SpinOutcome> {
    return this.spins.find(assertGuestId(guestId), assertSpinId(id));
  }
}
