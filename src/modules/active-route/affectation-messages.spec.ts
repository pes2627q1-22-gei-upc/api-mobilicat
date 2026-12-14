import { TIncident } from '../../database/enums';
import { Language } from '../preferences/enums/language.enum';
import { affectationMessage } from './affectation-messages';
import { AffectationType } from './enums/affectation-type.enum';
import type { RouteAffectation } from './interfaces/active-route.interface';

const base: RouteAffectation = {
  id: 'x',
  type: AffectationType.INCIDENT,
  sequence: 1,
  lineName: 'L3',
  delaySeconds: null,
  incidentType: TIncident.SERVICE_CUT,
  isConfirmed: false,
  description: 'Text de l’usuari',
};
const bodyOf = (language: Language, ...affectations: RouteAffectation[]) =>
  affectationMessage(language, 'Sants', affectations).body;

describe('affectationMessage', () => {
  it('does not say what a user wrote', () => {
    for (const language of Object.values(Language)) {
      for (const isConfirmed of [true, false]) {
        expect(bodyOf(language, { ...base, isConfirmed })).not.toContain(
          'Text',
        );
      }
    }
    expect(bodyOf(Language.CA, base)).toBe(
      "L3: un usuari ha informat d'una incidència (tall de servei).",
    );
  });

  it('counts the other affectations', () => {
    const cancellation = { ...base, type: AffectationType.CANCELLATION };
    expect(bodyOf(Language.EN, cancellation, base)).toBe(
      'L3: the trip you were taking is not running. And 1 more alert.',
    );
    expect(bodyOf(Language.ES, cancellation, base, base)).toMatch(
      /Y 2 avisos más\.$/,
    );
  });

  it('shortens the text of the operator', () => {
    const alert = { ...base, type: AffectationType.ALERT };
    expect(
      bodyOf(Language.CA, { ...alert, description: 'a'.repeat(500) }),
    ).toHaveLength(180);
    expect(bodyOf(Language.CA, { ...alert, description: null })).toBe(
      "L3: avís de l'operador.",
    );
  });
});
