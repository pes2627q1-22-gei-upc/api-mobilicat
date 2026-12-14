import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { QueryFailedError } from 'typeorm';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TReportReason, TReportTarget } from '../../database/enums';
import { ReportNotifier } from './report-notifier.service';
import { ReportsService } from './reports.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const TARGET = 'd4e5f6a7-0000-4000-8000-000000000004';
const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';

const dto = {
  targetType: TReportTarget.CHAT_MESSAGE,
  targetId: TARGET,
  reason: TReportReason.SPAM,
};

describe('ReportsService', () => {
  let service: ReportsService;
  const reportsRepo = { create: jest.fn(), save: jest.fn() };
  const messagesRepo = { findOneBy: jest.fn() };
  const incidentsRepo = { findOneBy: jest.fn() };
  const notifier = { notify: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    reportsRepo.create.mockImplementation((value: unknown) => value);
    reportsRepo.save.mockResolvedValue({ reportId: 'r1' });
    messagesRepo.findOneBy.mockResolvedValue({
      messageId: TARGET,
      userId: JORDI,
      routeId: LINE,
      content: 'Compra seguidors',
    });
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: getRepositoryToken(ContentReport), useValue: reportsRepo },
        { provide: getRepositoryToken(ChatMessage), useValue: messagesRepo },
        { provide: getRepositoryToken(Incident), useValue: incidentsRepo },
        { provide: ReportNotifier, useValue: notifier },
      ],
    }).compile();
    service = moduleRef.get(ReportsService);
  });

  it('keeps a copy of the message reported', async () => {
    await expect(service.create(MARTA, dto)).resolves.toEqual({
      reportId: 'r1',
    });
    expect(reportsRepo.save).toHaveBeenCalledWith({
      reporterId: MARTA,
      targetType: TReportTarget.CHAT_MESSAGE,
      targetId: TARGET,
      content: 'Compra seguidors',
      authorId: JORDI,
      routeId: LINE,
      reason: TReportReason.SPAM,
      comment: null,
    });
    expect(notifier.notify).toHaveBeenCalledWith({ reportId: 'r1' });
  });

  it('keeps a copy of the incident reported', async () => {
    incidentsRepo.findOneBy.mockResolvedValue({
      incidentId: TARGET,
      userId: JORDI,
      routeId: null,
      description: 'Mentida',
    });
    await service.create(MARTA, {
      ...dto,
      targetType: TReportTarget.INCIDENT,
      comment: 'No és veritat',
    });
    expect(reportsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Mentida',
        authorId: JORDI,
        routeId: null,
        comment: 'No és veritat',
      }),
    );
  });

  it.each([
    [TReportTarget.CHAT_MESSAGE, /^Message .* not found$/],
    [TReportTarget.INCIDENT, /^Incident .* not found$/],
  ])('answers 404 to a missing %s', async (targetType, message) => {
    messagesRepo.findOneBy.mockResolvedValue(null);
    incidentsRepo.findOneBy.mockResolvedValue(null);
    await expect(
      service.create(MARTA, { ...dto, targetType }),
    ).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(message) as string,
    });
  });

  it('answers 403 to a report of your own content', async () => {
    await expect(service.create(JORDI, dto)).rejects.toMatchObject({
      status: 403,
    });
    expect(reportsRepo.save).not.toHaveBeenCalled();
  });

  it('answers 409 to a second report of the same content', async () => {
    reportsRepo.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error(), {
          code: '23505',
          constraint: 'uq_content_reports_reporter_target',
        }),
      ),
    );
    await expect(service.create(MARTA, dto)).rejects.toMatchObject({
      status: 409,
    });
    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('does not hide other database errors', async () => {
    const error = new Error('connection lost');
    reportsRepo.save.mockRejectedValue(error);
    await expect(service.create(MARTA, dto)).rejects.toBe(error);
  });
});
