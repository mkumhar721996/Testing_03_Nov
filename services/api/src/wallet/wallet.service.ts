import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { STARTING_BALANCE } from '../player/player.constants';
import { WALLET_REPOSITORY, type SessionRow, type WalletRepository } from './wallet.repository';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CLOCK = Symbol('CLOCK');

export interface GuestEntry {
  guestId: string;
  balance: number;
  operator: { slug: string; name: string };
}

@Injectable()
export class WalletService {
  constructor(
    @Inject(WALLET_REPOSITORY) private readonly repo: WalletRepository,
    @Inject(CLOCK) private readonly clock: () => Date,
  ) {}

  async enter(slug: string, existingGuestId: string | undefined): Promise<GuestEntry> {
    const operator = await this.repo.findOperatorBySlug(slug);
    if (!operator || !operator.active) throw new NotFoundException('This link is not valid');
    const now = this.clock();
    const operatorInfo = { slug: operator.slug, name: operator.name };

    const existing = existingGuestId ? await this.repo.findSession(existingGuestId) : null;
    if (existing && existing.operatorId === operator.id && !this.expired(existing, now)) {
      await this.repo.touch(existing.id, now);
      return { guestId: existing.id, balance: existing.balance, operator: operatorInfo };
    }

    const guestId = randomUUID();
    const balance = operator.startingBalance ?? STARTING_BALANCE;
    await this.repo.createSession(guestId, operator.id, balance, now);
    return { guestId, balance, operator: operatorInfo };
  }

  async balance(guestId: string): Promise<number> {
    const session = await this.liveSession(guestId);
    await this.repo.touch(session.id, this.clock());
    return session.balance;
  }

  async reset(guestId: string): Promise<number> {
    const session = await this.liveSession(guestId);
    const startingBalance = session.operatorStartingBalance ?? STARTING_BALANCE;
    const balance = await this.repo.resetIfZero(session.id, startingBalance, this.clock());
    if (balance === null) throw new BadRequestException('The balance can only be reset at zero');
    return balance;
  }

  private async liveSession(guestId: string): Promise<SessionRow> {
    const session = await this.repo.findSession(guestId);
    if (!session || !session.operatorActive || this.expired(session, this.clock())) {
      throw new UnauthorizedException('No guest session; open the operator link to start one');
    }
    return session;
  }

  private expired(session: SessionRow, now: Date): boolean {
    return now.getTime() - session.lastSeenAt.getTime() > SESSION_TTL_MS;
  }
}
