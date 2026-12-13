import { BadRequestException } from '@nestjs/common';
import { FindOperator } from 'typeorm';
import { IncidentStatus } from '../enums/incident-status.enum';
import {
  assertValidEnd,
  incidentStatus,
  resolveValidity,
  statusWhere,
} from './incident-validity.helper';

const NOW = new Date('2026-11-27T12:00:00Z');
const at = (iso: string) => new Date(iso);

describe('incidentStatus', () => {
  it.each([
    [
      'starts later',
      '2026-11-27T13:00:00Z',
      '2026-11-27T14:00:00Z',
      'SCHEDULED',
    ],
    [
      'started and has not ended',
      '2026-11-27T11:00:00Z',
      '2026-11-27T13:00:00Z',
      'ACTIVE',
    ],
    [
      'starts right now',
      '2026-11-27T12:00:00Z',
      '2026-11-27T13:00:00Z',
      'ACTIVE',
    ],
    ['ended', '2026-11-27T09:00:00Z', '2026-11-27T11:00:00Z', 'EXPIRED'],
    [
      'ends right now',
      '2026-11-27T10:00:00Z',
      '2026-11-27T12:00:00Z',
      'EXPIRED',
    ],
  ])('is %s', (_, startsAt, endsAt, status) => {
    expect(
      incidentStatus({ startsAt: at(startsAt), endsAt: at(endsAt) }, NOW),
    ).toBe(status);
  });

  it('is ACTIVE without an end once started', () => {
    expect(
      incidentStatus(
        { startsAt: at('2026-11-20T00:00:00Z'), endsAt: null },
        NOW,
      ),
    ).toBe(IncidentStatus.ACTIVE);
  });
});

describe('statusWhere', () => {
  // The SQL operator and value of each condition, to compare them
  const describeWhere = (status: IncidentStatus) =>
    statusWhere(status, NOW).map((condition) =>
      Object.fromEntries(
        Object.entries(condition).map(([key, op]) => [
          key,
          [(op as FindOperator<Date>).type, (op as FindOperator<Date>).value],
        ]),
      ),
    );

  it('SCHEDULED: starts after now', () => {
    expect(describeWhere(IncidentStatus.SCHEDULED)).toEqual([
      { startsAt: ['moreThan', NOW] },
    ]);
  });

  it('ACTIVE: started, and with no end or one after now', () => {
    expect(describeWhere(IncidentStatus.ACTIVE)).toEqual([
      { startsAt: ['lessThanOrEqual', NOW], endsAt: ['isNull', undefined] },
      { startsAt: ['lessThanOrEqual', NOW], endsAt: ['moreThan', NOW] },
    ]);
  });

  it('EXPIRED: ended by now', () => {
    expect(describeWhere(IncidentStatus.EXPIRED)).toEqual([
      { endsAt: ['lessThanOrEqual', NOW] },
    ]);
  });
});

describe('assertValidEnd', () => {
  const start = at('2026-11-27T12:00:00Z');

  it('accepts an end within 24 h', () => {
    expect(() =>
      assertValidEnd(start, at('2026-11-28T12:00:00Z')),
    ).not.toThrow();
  });

  it.each([
    ['equal to the start', '2026-11-27T12:00:00Z'],
    ['before the start', '2026-11-27T11:00:00Z'],
    ['more than 24 h later', '2026-11-28T12:00:01Z'],
  ])('rejects an end %s', (_, endsAt) => {
    expect(() => assertValidEnd(start, at(endsAt))).toThrow(
      BadRequestException,
    );
  });
});

describe('resolveValidity', () => {
  it('starts now and lasts 2 h by default', () => {
    expect(resolveValidity({}, NOW)).toEqual({
      startsAt: NOW,
      endsAt: at('2026-11-27T14:00:00Z'),
    });
  });

  it('lasts 2 h from the start it was given', () => {
    expect(
      resolveValidity({ startsAt: '2026-11-27T15:00:00+01:00' }, NOW),
    ).toEqual({
      startsAt: at('2026-11-27T14:00:00Z'),
      endsAt: at('2026-11-27T16:00:00Z'),
    });
  });

  it('keeps the end it was given', () => {
    expect(
      resolveValidity({ endsAt: '2026-11-27T12:30:00Z' }, NOW).endsAt,
    ).toEqual(at('2026-11-27T12:30:00Z'));
  });

  it.each([
    ['1 h ago', '2026-11-27T11:00:00Z'],
    ['24 h from now', '2026-11-28T12:00:00Z'],
  ])('accepts a start %s (the limit)', (_, startsAt) => {
    expect(() => resolveValidity({ startsAt }, NOW)).not.toThrow();
  });

  it.each([
    ['more than 1 h ago', '2026-11-27T10:59:59Z'],
    ['more than 24 h from now', '2026-11-28T12:00:01Z'],
  ])('rejects a start %s', (_, startsAt) => {
    expect(() => resolveValidity({ startsAt }, NOW)).toThrow(
      BadRequestException,
    );
  });

  it('rejects an end before the start', () => {
    expect(() =>
      resolveValidity({ endsAt: '2026-11-27T11:59:00Z' }, NOW),
    ).toThrow(BadRequestException);
  });
});
