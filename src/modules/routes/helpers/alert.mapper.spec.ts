import { AlertCause } from '../enums/alert-cause.enum';
import { AlertEffect } from '../enums/alert-effect.enum';
import { AlertSeverity } from '../enums/alert-severity.enum';
import { alertIdOf, toAlert } from './alert.mapper';
import { alert, lookup, UUID } from './otp-plan.fixture';

const AT = Date.parse('2026-11-19T12:00:00Z');

describe('alertIdOf', () => {
  it('turns the OTP id into <feed>:<entity id>', () => {
    // A real id of the Renfe feed
    expect(alertIdOf('QWxlcnQ6cmVuZmU6QVZJU09fNTA1NDYz')).toBe(
      'renfe:AVISO_505463',
    );
  });

  it('keeps an id in another format', () => {
    expect(alertIdOf('plain-id')).toBe('plain-id');
  });
});

describe('toAlert', () => {
  it('maps every field', () => {
    expect(toAlert(alert(), lookup(), AT)).toEqual({
      id: 'tmb:VAGA-1',
      effect: AlertEffect.REDUCED_SERVICE,
      cause: AlertCause.STRIKE,
      severity: AlertSeverity.WARNING,
      header: 'Vaga',
      description: 'Serveis mínims',
      language: 'ca',
      url: 'https://www.tmb.cat',
      activeFrom: '2026-11-19T04:00:00Z',
      activeUntil: '2026-11-19T23:00:00Z',
      routeIds: [UUID.l2],
      // Every stop of ours for it, of any agency
      stopIds: [UUID.otherSagradaFamilia, UUID.sagradaFamilia],
    });
  });

  it('defaults the enums', () => {
    expect(
      toAlert(
        alert({
          alertEffect: null,
          alertCause: 'NEW_CAUSE',
          alertSeverityLevel: null,
        }),
        lookup(),
        AT,
      ),
    ).toMatchObject({
      effect: AlertEffect.UNKNOWN_EFFECT,
      cause: AlertCause.UNKNOWN_CAUSE,
      severity: AlertSeverity.UNKNOWN_SEVERITY,
    });
  });

  it('gives no header when the operator sent only a description', () => {
    // OTP fills alertHeaderText with the description (Renfe alerts)
    const result = toAlert(
      alert({
        alertHeaderText: 'Ascensor fuera de servicio',
        alertDescriptionText: 'Ascensor fuera de servicio',
        alertHeaderTextTranslations: [],
        alertDescriptionTextTranslations: [
          { language: 'es', text: 'Ascensor fuera de servicio' },
        ],
      }),
      lookup(),
      AT,
    );
    expect(result).toMatchObject({
      header: null,
      description: 'Ascensor fuera de servicio',
      language: 'es',
    });
  });

  it('keeps the translation picked by default, with its tag', () => {
    const result = toAlert(
      alert({
        alertHeaderText: 'Desviament',
        alertHeaderTextTranslations: [
          { language: 'es', text: 'Desvío' },
          { language: 'ca', text: 'Desviament' },
        ],
        alertDescriptionTextTranslations: [],
      }),
      lookup(),
      AT,
    );
    expect(result).toMatchObject({
      header: 'Desviament',
      description: null,
      language: 'ca',
    });
  });

  it('picks the period of the time of the stretch', () => {
    const periods = [
      { start: '2026-11-18T00:00:00Z', end: '2026-11-18T23:00:00Z' },
      { start: '2026-11-20T00:00:00Z', end: null },
      { start: '2026-11-19T10:00:00Z', end: '2026-11-19T14:00:00Z' },
    ];
    const at = (iso: string) =>
      toAlert(alert({ activityPeriods: periods }), lookup(), Date.parse(iso));

    expect(at('2026-11-19T12:00:00Z')).toMatchObject({
      activeFrom: '2026-11-19T10:00:00Z',
      activeUntil: '2026-11-19T14:00:00Z',
    });
    // Between periods: the next one to start
    expect(at('2026-11-19T15:00:00Z')).toMatchObject({
      activeFrom: '2026-11-20T00:00:00Z',
      activeUntil: null,
    });
    expect(toAlert(alert({ activityPeriods: [] }), lookup(), AT)).toMatchObject(
      { activeFrom: null, activeUntil: null },
    );
  });

  it('collects routes and stops of every kind of entity, ours only', () => {
    const result = toAlert(
      alert({
        entities: [
          {
            __typename: 'StopOnRoute',
            stop: { gtfsId: 'tmb:1.213' },
            route: { gtfsId: 'tmb:1.2.1' },
          },
          { __typename: 'Pattern', route: { gtfsId: 'tmb:1.2.1' } },
          { __typename: 'StopOnTrip', stop: { gtfsId: 'tmb:1.214' } },
          { __typename: 'Stop', gtfsId: 'tmb:unknown' },
          { __typename: 'Agency' },
          { __typename: 'Unknown' },
          null,
        ],
      }),
      lookup(),
      AT,
    );
    expect(result.routeIds).toEqual([UUID.l2]);
    expect(result.stopIds).toEqual([UUID.passeigDeGracia, UUID.tetuan]);
  });
});
