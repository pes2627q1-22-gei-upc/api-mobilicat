import type { Repository } from 'typeorm';
import type { Incident } from '../../database/entities/community/incident.entity';
import { at, L3 } from './active-route.fixture';
import type { ActiveRouteOtpService } from './active-route-otp.service';
import { AffectationDetector } from './affectation-detector.service';
import { AffectationType } from './enums/affectation-type.enum';

const affectation = (type: AffectationType) => ({
  id: type,
  type,
  sequence: 1,
  lineName: 'L3',
  delaySeconds: null,
  incidentType: null,
  isConfirmed: true,
  description: null,
});

describe('AffectationDetector', () => {
  const otp = { resolveTrips: jest.fn(), getStatus: jest.fn() };
  const find = jest.fn();
  const detector = new AffectationDetector(
    otp as unknown as ActiveRouteOtpService,
    { find } as unknown as Repository<Incident>,
  );
  const route = (userId: string) => ({
    userId,
    stretches: [L3],
    affectations: [
      affectation(AffectationType.DELAY),
      affectation(AffectationType.INCIDENT),
    ],
  });

  beforeEach(() => {
    jest.resetAllMocks();
    otp.resolveTrips.mockImplementation((stretches: unknown) =>
      Promise.resolve(stretches),
    );
    otp.getStatus.mockResolvedValue({ calls: new Map(), alerts: new Map() });
    find.mockResolvedValue([]);
  });

  it('does not tell users about their own incidents', async () => {
    find.mockResolvedValue([
      { incidentId: 'i1', routeId: 'l3', locationId: null, userId: 'marta' },
    ]);
    const [marta, pau] = await detector.detect(
      [route('marta'), route('pau')],
      at(8),
    );
    expect(marta.affectations).toEqual([]);
    expect(pau.affectations).toMatchObject([{ id: 'incident:i1' }]);
  });

  it('keeps what OTP said when it does not answer', async () => {
    otp.getStatus.mockResolvedValue(null);
    const [found] = await detector.detect([route('marta')], at(8));
    expect(found.affectations).toEqual([affectation(AffectationType.DELAY)]);
  });
});
