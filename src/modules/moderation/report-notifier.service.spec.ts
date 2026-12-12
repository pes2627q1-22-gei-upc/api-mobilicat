import { Logger } from '@nestjs/common';
import { LessThan, type Repository } from 'typeorm';
import type { ContentReport } from '../../database/entities/community/content-report.entity';
import type { User } from '../../database/entities/user/user.entity';
import { TReportReason, TReportTarget } from '../../database/enums';
import type { PushMessage, PushService } from '../notifications/push.service';
import { Language } from '../preferences/enums/language.enum';
import { ReportNotifier } from './report-notifier.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const ADMIN = '6f1c2e3d-0000-4000-8000-000000000009';
const TARGET = 'd4e5f6a7-0000-4000-8000-000000000004';
const ROUTE = 'a1b2c3d4-0000-4000-8000-000000000005';
const CREATED_AT = new Date('2026-12-01T10:00:00Z');

const report = {
  reportId: 'r1',
  reporterId: MARTA,
  authorId: JORDI,
  targetType: TReportTarget.CHAT_MESSAGE,
  targetId: TARGET,
  routeId: ROUTE,
  reason: TReportReason.SPAM,
  content: 'Compra seguidors',
  createdAt: CREATED_AT,
} as ContentReport;

type Send = [string[], (language: Language) => PushMessage, object];

describe('ReportNotifier', () => {
  const reportsRepo = { existsBy: jest.fn() };
  const usersRepo = { find: jest.fn() };
  const push = { send: jest.fn<Promise<void>, Send>() };
  const notifier = new ReportNotifier(
    reportsRepo as unknown as Repository<ContentReport>,
    usersRepo as unknown as Repository<User>,
    push as unknown as PushService,
  );
  let logged: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    reportsRepo.existsBy.mockResolvedValue(false);
    usersRepo.find.mockResolvedValue([{ userId: ADMIN }]);
    push.send.mockResolvedValue();
  });

  it('tells the author and the administrators', async () => {
    await notifier.notify(report);

    const [toAuthor, toAdmins] = push.send.mock.calls;
    expect(toAuthor[0]).toEqual([JORDI]);
    expect(toAuthor[2]).toEqual({
      type: 'CONTENT_REPORTED',
      targetType: TReportTarget.CHAT_MESSAGE,
      targetId: TARGET,
      routeId: ROUTE,
    });
    expect(toAdmins[0]).toEqual([ADMIN]);
    expect(toAdmins[1](Language.CA)).toEqual({
      title: 'Missatge denunciat',
      body: 'Motiu: spam',
    });
    expect(toAdmins[2]).toEqual({
      type: 'REPORT_TO_REVIEW',
      targetType: TReportTarget.CHAT_MESSAGE,
      targetId: TARGET,
      routeId: ROUTE,
    });
  });

  it('leaves the line out when the report has none', async () => {
    await notifier.notify(Object.assign({}, report, { routeId: null }));

    expect(push.send).toHaveBeenCalledTimes(2);
    for (const [, , data] of push.send.mock.calls) {
      expect(data).not.toHaveProperty('routeId');
    }
  });

  it('says neither who reported it nor what it said', async () => {
    await notifier.notify(report);

    const sent = JSON.stringify(
      push.send.mock.calls.map(([, messageIn, data]) => [
        Object.values(Language).map(messageIn),
        data,
      ]),
    );
    expect(sent).not.toContain(MARTA);
    expect(sent).not.toContain('Compra seguidors');
  });

  it('does not tell an administrator about their own report', async () => {
    await notifier.notify(Object.assign({}, report, { reporterId: ADMIN }));

    expect(push.send.mock.calls[1][0]).toEqual([]);
  });

  it('notifies only the first pending report of a content', async () => {
    reportsRepo.existsBy.mockResolvedValue(true);

    await notifier.notify(report);

    expect(push.send).not.toHaveBeenCalled();
  });

  it('counts only older reports, so that two at once are not both silent', async () => {
    await notifier.notify(report);

    expect(reportsRepo.existsBy).toHaveBeenCalledWith(
      expect.objectContaining({ createdAt: LessThan(CREATED_AT) }),
    );
  });

  it('tells the administrators even if telling the author fails', async () => {
    push.send.mockRejectedValueOnce(new Error('Firebase is down'));

    await expect(notifier.notify(report)).resolves.toBeUndefined();

    expect(push.send).toHaveBeenCalledTimes(2);
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('never throws', async () => {
    reportsRepo.existsBy.mockRejectedValue(new Error('connection lost'));

    await expect(notifier.notify(report)).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
  });
});
