import { Controller, Get, Headers } from '@nestjs/common';
import { assertGuestId } from '../player/guest-id';
import { SpinHistoryService, type SpinHistoryRow } from './spin-history.service';

@Controller('spins')
export class SpinHistoryController {
  constructor(private readonly service: SpinHistoryService) {}

  @Get()
  async history(@Headers('x-guest-id') guestId: string | undefined): Promise<SpinHistoryRow[]> {
    return this.service.list(assertGuestId(guestId));
  }
}
