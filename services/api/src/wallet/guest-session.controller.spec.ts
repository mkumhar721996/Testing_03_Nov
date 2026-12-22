import { randomUUID } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { GuestSessionController } from './guest-session.controller';
import type { WalletService } from './wallet.service';

const entry = { guestId: randomUUID(), balance: 100, operator: { slug: 'acme', name: 'Acme' } };

function controller(enter = vi.fn().mockResolvedValue(entry)) {
  return { enter, controller: new GuestSessionController({ enter } as unknown as WalletService) };
}

describe('GuestSessionController', () => {
  it('starts a guest session for the operator (AC1, AC2)', async () => {
    const { controller: c, enter } = controller();
    expect(await c.enter({ operator: 'acme' }, undefined)).toEqual(entry);
    expect(enter).toHaveBeenCalledWith('acme', undefined);
  });

  it('passes a valid guest id header and ignores a malformed one', async () => {
    const { controller: c, enter } = controller();
    const id = randomUUID();
    await c.enter({ operator: 'acme' }, id);
    await c.enter({ operator: 'acme' }, 'not-a-uuid');
    expect(enter).toHaveBeenNthCalledWith(1, 'acme', id);
    expect(enter).toHaveBeenNthCalledWith(2, 'acme', undefined);
  });

  it('answers an unknown operator with 404 (AC15)', async () => {
    const { controller: c } = controller(vi.fn().mockRejectedValue(new NotFoundException('This link is not valid')));
    await expect(c.enter({ operator: 'nope' }, undefined)).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([undefined, {}, { operator: 5 }, { operator: '' }])('rejects body %j with 400', async (body) => {
    const { controller: c } = controller();
    await expect(c.enter(body as never, undefined)).rejects.toBeInstanceOf(BadRequestException);
  });
});
