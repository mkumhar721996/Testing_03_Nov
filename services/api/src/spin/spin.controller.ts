import { Body, Controller, Headers, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { assertGuestId } from '../player/guest-id';
import { SpinService, type SpinOutcome } from './spin.service';

/** Only `bet` is read; any other property (e.g. a client grid) is ignored. */
export interface SpinBody {
  bet: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('spin')
export class SpinController {
  constructor(private readonly spins: SpinService) {}

  @Post()
  async spin(
    @Headers('x-guest-id') guestId: string | undefined,
    @Body() body: SpinBody,
  ): Promise<SpinOutcome> {
    return this.spins.spin(assertGuestId(guestId), body?.bet);
  }

  @Post(':spinId/collect')
  @HttpCode(200)
  async collect(
    @Headers('x-guest-id') guestId: string | undefined,
    @Param('spinId') spinId: string,
  ) {
    const playerId = assertGuestId(guestId);
    // A malformed id can never match a spin; answer 404 instead of a database error.
    if (!UUID.test(spinId)) throw new NotFoundException('There is no win to collect for that spin.');
    return this.spins.collect(playerId, spinId);
  }
}
