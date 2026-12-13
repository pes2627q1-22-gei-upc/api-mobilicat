import { TReportReason, TReportTarget } from '../../database/enums';
import type { PushMessage } from '../notifications/push.service';
import { Language } from '../preferences/enums/language.enum';

// Neither says who reported it, nor what it said: a notification can be read
// on a locked screen

const AUTHOR: Record<Language, Record<TReportTarget, PushMessage>> = {
  [Language.CA]: {
    [TReportTarget.CHAT_MESSAGE]: {
      title: 'Han denunciat un missatge teu',
      body: 'Un administrador revisarà el que vas escriure al xat.',
    },
    [TReportTarget.INCIDENT]: {
      title: 'Han denunciat una incidència teva',
      body: 'Un administrador revisarà la incidència que vas informar.',
    },
  },
  [Language.ES]: {
    [TReportTarget.CHAT_MESSAGE]: {
      title: 'Han denunciado un mensaje tuyo',
      body: 'Un administrador revisará lo que escribiste en el chat.',
    },
    [TReportTarget.INCIDENT]: {
      title: 'Han denunciado una incidencia tuya',
      body: 'Un administrador revisará la incidencia que informaste.',
    },
  },
  [Language.EN]: {
    [TReportTarget.CHAT_MESSAGE]: {
      title: 'One of your messages was reported',
      body: 'An administrator will review what you wrote in the chat.',
    },
    [TReportTarget.INCIDENT]: {
      title: 'One of your incidents was reported',
      body: 'An administrator will review the incident you reported.',
    },
  },
};

const ADMIN_TITLE: Record<Language, Record<TReportTarget, string>> = {
  [Language.CA]: {
    [TReportTarget.CHAT_MESSAGE]: 'Missatge denunciat',
    [TReportTarget.INCIDENT]: 'Incidència denunciada',
  },
  [Language.ES]: {
    [TReportTarget.CHAT_MESSAGE]: 'Mensaje denunciado',
    [TReportTarget.INCIDENT]: 'Incidencia denunciada',
  },
  [Language.EN]: {
    [TReportTarget.CHAT_MESSAGE]: 'Message reported',
    [TReportTarget.INCIDENT]: 'Incident reported',
  },
};

// The same names as in the app
const REASON: Record<Language, Record<TReportReason, string>> = {
  [Language.CA]: {
    [TReportReason.SPAM]: 'Motiu: spam',
    [TReportReason.OFFENSIVE]: 'Motiu: contingut ofensiu o assetjament',
    [TReportReason.MISINFORMATION]: 'Motiu: informació falsa',
    [TReportReason.OTHER]: 'Motiu: altres',
  },
  [Language.ES]: {
    [TReportReason.SPAM]: 'Motivo: spam',
    [TReportReason.OFFENSIVE]: 'Motivo: contenido ofensivo o acoso',
    [TReportReason.MISINFORMATION]: 'Motivo: información falsa',
    [TReportReason.OTHER]: 'Motivo: otros',
  },
  [Language.EN]: {
    [TReportReason.SPAM]: 'Reason: spam',
    [TReportReason.OFFENSIVE]: 'Reason: offensive content or harassment',
    [TReportReason.MISINFORMATION]: 'Reason: false information',
    [TReportReason.OTHER]: 'Reason: other',
  },
};

/** What the author of a reported content gets. */
export function authorMessage(
  language: Language,
  targetType: TReportTarget,
): PushMessage {
  return AUTHOR[language][targetType];
}

/** What the administrators get. */
export function adminMessage(
  language: Language,
  targetType: TReportTarget,
  reason: TReportReason,
): PushMessage {
  return {
    title: ADMIN_TITLE[language][targetType],
    body: REASON[language][reason],
  };
}
