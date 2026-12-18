import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { assertGuestId } from '../player/guest-id';
import {
  SpinService,
  type FreeGamesState,
  type FreeSpinOutcome,
  type SpinOutcome,
} from './spin.service';

/** Only `bet` is read; any other property (e.g. a client grid) is ignored. */
export interface SpinBody {
  bet: number;
}

/** `index` is the 1-based free spin the client believes is next; the server checks it. */
export interface FreeSpinBody {
  index: number;
}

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

  @Get('free')
  async freeGames(@Headers('x-guest-id') guestId: string | undefined): Promise<FreeGamesState> {
    return this.spins.getFreeGames(assertGuestId(guestId));
  }

  /**
   * Deliberately ignores the request's abort signal: the spin is stored and credited in one
   * transaction, so a client that disconnects still gets its spin completed.
   */
  @Post('free')
  async playFree(
    @Headers('x-guest-id') guestId: string | undefined,
    @Body() body: FreeSpinBody,
  ): Promise<FreeSpinOutcome> {
    return this.spins.playFreeSpin(assertGuestId(guestId), body?.index);
  }
}
