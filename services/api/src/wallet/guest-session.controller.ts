import { BadRequestException, Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { WalletService, type GuestEntry } from './wallet.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('guest-sessions')
export class GuestSessionController {
  constructor(private readonly wallet: WalletService) {}

  @Post()
  @HttpCode(200)
  async enter(
    @Body() body: { operator?: unknown } | undefined,
    @Headers('x-guest-id') guestId: string | undefined,
  ): Promise<GuestEntry> {
    const operator = body?.operator;
    if (typeof operator !== 'string' || operator === '') {
      throw new BadRequestException('operator is required');
    }
    // A missing or malformed id just means "no existing session".
    return this.wallet.enter(operator, guestId && UUID.test(guestId) ? guestId : undefined);
  }
}
