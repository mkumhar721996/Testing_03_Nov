import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { WalletService } from '../wallet/wallet.service';
import { BalanceController } from './balance.controller';

function fakeWallet(overrides: Partial<Record<'balance' | 'reset', unknown>> = {}) {
  return {
    balance: vi.fn().mockResolvedValue(40),
    reset: vi.fn().mockResolvedValue(100),
    ...overrides,
  } as unknown as WalletService;
}

describe('BalanceController', () => {
  it('returns the server balance for the guest id (AC7)', async () => {
    const wallet = fakeWallet();
    const id = randomUUID();
    expect(await new BalanceController(wallet).balance(id)).toEqual({ balance: 40 });
    expect(wallet.balance).toHaveBeenCalledWith(id);
  });

  it.each([undefined, 'not-a-uuid'])('rejects guest id %s with 400', async (id) => {
    const err = await new BalanceController(fakeWallet()).balance(id).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
  });

  it('resets and returns the new balance, again on a second claim (AC5, AC18)', async () => {
    const controller = new BalanceController(fakeWallet());
    const id = randomUUID();
    expect(await controller.reset(id)).toEqual({ balance: 100 });
    expect(await controller.reset(id)).toEqual({ balance: 100 });
  });

  it.each(['put', 'patch', 'post'] as const)(
    'refuses a client request to set the balance via %s with 403 (AC8, AC16)',
    (method) => {
      const controller = new BalanceController(fakeWallet());
      expect(() => controller[method]()).toThrow(ForbiddenException);
      expect(() => controller[method]()).toThrow('cannot be changed by a client');
    },
  );
});
