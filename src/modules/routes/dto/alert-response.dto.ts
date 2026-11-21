import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import {
  ALERT_CAUSE_DOC,
  ALERT_EFFECT_DOC,
  ALERT_SEVERITY_DOC,
} from '../docs/enum-descriptions';
import { AlertCause } from '../enums/alert-cause.enum';
import { AlertEffect } from '../enums/alert-effect.enum';
import { AlertSeverity } from '../enums/alert-severity.enum';

/**
 * A service alert published by an operator (GTFS-Realtime), such as a
 * strike, a detour or a broken lift. Only public transport has alerts.
 */
export class AlertResponseDto {
  @Expose()
  @ApiProperty({
    example: 'tmb:VAGA-20261112',
    description:
      'Opaque id of the alert: the operator feed plus the id the operator ' +
      'gives it. It stays the same while the alert lasts, so the client can ' +
      'tell alerts apart: the same alert appears in full in every stretch ' +
      'it affects. Do not parse it',
  })
  id: string;

  @Expose()
  @ApiProperty({
    enum: AlertEffect,
    enumName: 'AlertEffect',
    description: ALERT_EFFECT_DOC,
  })
  effect: AlertEffect;

  @Expose()
  @ApiProperty({
    enum: AlertCause,
    enumName: 'AlertCause',
    description: ALERT_CAUSE_DOC,
  })
  cause: AlertCause;

  @Expose()
  @ApiProperty({
    enum: AlertSeverity,
    enumName: 'AlertSeverity',
    description: ALERT_SEVERITY_DOC,
  })
  severity: AlertSeverity;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'L3 interrompuda entre Zona Universitària i Palau Reial',
    description:
      'Short summary, meant as a title. In the language the operator ' +
      'publishes it in (usually Catalan or Spanish); it is not ' +
      'translated. Null if the operator sent none',
  })
  header: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example:
      'Per obres, el servei es fa amb autobusos entre aquestes estacions.',
    description:
      'Full text of the alert, in the language the operator publishes it ' +
      'in; it is not translated. Null if the operator sent none',
  })
  description: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'ca',
    description:
      'Language of `header` and `description`, as the BCP 47 tag the ' +
      'operator put on the text (e.g. `ca`, `es`, `en`). The text is never ' +
      'translated, this only says what language it came in. Null if the ' +
      'operator gave no tag or sent no text',
  })
  language: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    description:
      'Link to a page of the operator with more information. Null if the ' +
      'operator sent none',
  })
  url: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-11-12T05:00:00Z',
    description:
      'Start of the period in which the alert applies, ISO 8601 in UTC. ' +
      'Null if the alert has no start, which means it is already active. ' +
      'When the operator sends several periods, the one that applies to ' +
      'the time of the stretch',
  })
  activeFrom: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-11-15T23:59:00Z',
    description:
      'End of the period in which the alert applies, ISO 8601 in UTC. ' +
      'Null if the alert has no known end',
  })
  activeUntil: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    isArray: true,
    description:
      'Ids of the lines in `/lines` that the alert is about. One alert can ' +
      'be about several lines, including lines the route does not use. ' +
      'Empty when it is about no line in particular (an agency, a trip or ' +
      'only stops). Lines that are not in our database are left out',
  })
  routeIds: string[];

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    isArray: true,
    description:
      'Ids of the stops in `/stops` that the alert is about. One alert can ' +
      'be about several stops, including stops of the stretch where the ' +
      'vehicle does not let the user on or off. Empty when it is about no ' +
      'stop in particular. Stops that are not in our database are left out',
  })
  stopIds: string[];
}
