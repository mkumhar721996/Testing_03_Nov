import { Controller, ForbiddenException, Get, Headers, Patch, Post, Put } from '@nestjs/common';
import { WalletService } from '../wallet/wallet.service';
import { assertGuestId } from './guest-id';

const SERVER_ONLY = 'The balance is set by the server and cannot be changed by a client';

@Controller('balance')
export class BalanceController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  async balance(@Headers('x-guest-id') guestId: string | undefined): Promise<{ balance: number }> {
    return { balance: await this.wallet.balance(assertGuestId(guestId)) };
  }

  @Post('reset')
  async reset(@Headers('x-guest-id') guestId: string | undefined): Promise<{ balance: number }> {
    return { balance: await this.wallet.reset(assertGuestId(guestId)) };
  }

  // The balance has no client-writable route: these refuse regardless of the body.
  @Put()
  put(): never {
    throw new ForbiddenException(SERVER_ONLY);
  }

  @Patch()
  patch(): never {
    throw new ForbiddenException(SERVER_ONLY);
  }

  @Post()
  post(): never {
    throw new ForbiddenException(SERVER_ONLY);
  }
}
