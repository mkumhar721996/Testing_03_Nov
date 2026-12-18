import { BadRequestException } from '@nestjs/common';
import { ACTIVITY_KINDS, type ActivityKind, type NewActivity, type TripRow } from './trip.model';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 86_400_000;

function isRealDate(value: string): boolean {
  return ISO_DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/** Every ISO date from start to end inclusive, computed in UTC so no local time zone shifts a day. */
export function datesBetween(start: string, end: string): string[] {
  const first = Date.parse(`${start}T00:00:00Z`);
  const count = Math.round((Date.parse(`${end}T00:00:00Z`) - first) / DAY_MS) + 1;
  return Array.from({ length: count }, (_, i) => new Date(first + i * DAY_MS).toISOString().slice(0, 10));
}

/** Validates a new-activity body against the trip's date range; throws 400 with a plain message. */
export function parseNewActivity(body: unknown, trip: TripRow): NewActivity {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) throw new BadRequestException('Enter a name for this activity.');
  const day = typeof b.day === 'string' ? b.day : '';
  if (!isRealDate(day) || day < trip.startDate || day > trip.endDate) {
    throw new BadRequestException('Choose a day within the trip.');
  }
  const time = typeof b.time === 'string' ? b.time : '';
  if (!TIME.test(time)) throw new BadRequestException('Enter a time as HH:MM.');
  if (!ACTIVITY_KINDS.includes(b.kind as ActivityKind)) throw new BadRequestException('Choose a type.');
  return { name, day, time, kind: b.kind as ActivityKind };
}
