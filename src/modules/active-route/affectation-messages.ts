import { TIncident } from '../../database/enums';
import type { PushMessage } from '../notifications/push.service';
import { Language } from '../preferences/enums/language.enum';
import { AffectationType } from './enums/affectation-type.enum';
import type { RouteAffectation } from './interfaces/active-route.interface';

/** Operators can send very long texts. */
const MAX_TEXT_LENGTH = 180;

interface Texts {
  title: (destination: string) => string;
  delay: (line: string, minutes: number) => string;
  cancellation: (line: string) => string;
  alert: (line: string) => string;
  incident: (line: string) => string;
  reported: (line: string) => string;
  types: Record<TIncident, string>;
  more: (count: number) => string;
}

const TEXTS: Record<Language, Texts> = {
  [Language.CA]: {
    title: (destination) => `Avís a la teva ruta cap a ${destination}`,
    delay: (line, minutes) => `${line}: ${minutes} min de retard.`,
    cancellation: (line) => `${line}: el viatge que havies d'agafar no passa.`,
    alert: (line) => `${line}: avís de l'operador.`,
    incident: (line) => `${line}: incidència confirmada`,
    reported: (line) => `${line}: un usuari ha informat d'una incidència`,
    types: {
      [TIncident.DELAY]: 'retard',
      [TIncident.SERVICE_CUT]: 'tall de servei',
      [TIncident.DETOUR]: 'desviament',
      [TIncident.TRAFFIC]: 'trànsit',
      [TIncident.OTHER]: 'altres',
    },
    more: (count) => (count === 1 ? 'I 1 avís més.' : `I ${count} avisos més.`),
  },
  [Language.ES]: {
    title: (destination) => `Aviso en tu ruta hacia ${destination}`,
    delay: (line, minutes) => `${line}: ${minutes} min de retraso.`,
    cancellation: (line) => `${line}: el viaje que tenías que coger no pasa.`,
    alert: (line) => `${line}: aviso del operador.`,
    incident: (line) => `${line}: incidencia confirmada`,
    reported: (line) => `${line}: un usuario ha informado de una incidencia`,
    types: {
      [TIncident.DELAY]: 'retraso',
      [TIncident.SERVICE_CUT]: 'corte de servicio',
      [TIncident.DETOUR]: 'desvío',
      [TIncident.TRAFFIC]: 'tráfico',
      [TIncident.OTHER]: 'otros',
    },
    more: (count) =>
      count === 1 ? 'Y 1 aviso más.' : `Y ${count} avisos más.`,
  },
  [Language.EN]: {
    title: (destination) => `Alert on your route to ${destination}`,
    delay: (line, minutes) => `${line}: ${minutes} min late.`,
    cancellation: (line) => `${line}: the trip you were taking is not running.`,
    alert: (line) => `${line}: alert from the operator.`,
    incident: (line) => `${line}: confirmed incident`,
    reported: (line) => `${line}: a user reported an incident`,
    types: {
      [TIncident.DELAY]: 'delay',
      [TIncident.SERVICE_CUT]: 'service cut',
      [TIncident.DETOUR]: 'detour',
      [TIncident.TRAFFIC]: 'traffic',
      [TIncident.OTHER]: 'other',
    },
    more: (count) =>
      count === 1 ? 'And 1 more alert.' : `And ${count} more alerts.`,
  },
};

function shorten(text: string): string {
  return text.length <= MAX_TEXT_LENGTH
    ? text
    : `${text.slice(0, MAX_TEXT_LENGTH - 1).trimEnd()}…`;
}

function bodyOf(texts: Texts, affectation: RouteAffectation): string {
  const { type, lineName, delaySeconds, incidentType, description } =
    affectation;
  switch (type) {
    case AffectationType.DELAY:
      return texts.delay(lineName, Math.round((delaySeconds ?? 0) / 60));
    case AffectationType.CANCELLATION:
      return texts.cancellation(lineName);
    case AffectationType.ALERT:
      return description
        ? shorten(`${lineName}: ${description}`)
        : texts.alert(lineName);
    case AffectationType.INCIDENT: {
      // Not what the user wrote: nobody has reviewed it, and a notification
      // can be read on a locked screen
      const text = affectation.isConfirmed ? texts.incident : texts.reported;
      const detail = texts.types[incidentType ?? TIncident.OTHER];
      return `${text(lineName)} (${detail}).`;
    }
  }
}

/** One notification for everything new: the most serious, and how many more. */
export function affectationMessage(
  language: Language,
  destination: string,
  affectations: RouteAffectation[],
): PushMessage {
  const texts = TEXTS[language];
  const [first, ...rest] = affectations;
  const body = bodyOf(texts, first);
  return {
    title: texts.title(destination),
    body: rest.length > 0 ? `${body} ${texts.more(rest.length)}` : body,
  };
}
