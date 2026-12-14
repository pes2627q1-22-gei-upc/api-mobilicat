import { type INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  type OpenAPIObject,
  type ParameterObject,
  type ReferenceObject,
  type SchemaObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { flagNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { BAD_REQUEST_EXAMPLES } from './docs/routes-errors.example';
import { AllowedTransitMode } from './enums/allowed-transit-mode.enum';
import { RoutingPreference } from './enums/routing-preference.enum';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';

const isRef = (value: unknown): value is ReferenceObject =>
  typeof value === 'object' && value !== null && '$ref' in value;

describe('Swagger docs of /routes', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RoutesController],
      providers: [{ provide: RoutesService, useValue: {} }],
    }).compile();
    app = moduleRef.createNestApplication();
    document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    flagNotImplemented(document);
  });

  afterAll(async () => {
    await app?.close();
  });

  const operation = () => document.paths['/routes'].get!;

  it('is implemented and documents every answer', () => {
    expect(operation().summary).not.toMatch(/^🚧 /);
    expect(Object.keys(operation().responses).sort()).toEqual([
      '200',
      '400',
      '503',
    ]);
  });

  it('gives full examples of the 200 answer', () => {
    const ok = operation().responses['200'] as {
      content: Record<string, { examples?: Record<string, unknown> }>;
    };
    expect(Object.keys(ok.content['application/json'].examples ?? {})).toEqual([
      'routes',
      'noRoute',
    ]);
  });

  it('gives an example of every error answer', () => {
    const examplesOf = (status: string) =>
      Object.keys(
        (
          operation().responses[status] as {
            content: Record<string, { examples?: Record<string, unknown> }>;
          }
        ).content['application/json'].examples ?? {},
      );
    expect(examplesOf('400')).toEqual(Object.keys(BAD_REQUEST_EXAMPLES));
    expect(examplesOf('503')).toEqual(['unavailable']);
  });

  it('does not mention the route planner it runs on', () => {
    expect(JSON.stringify(document)).not.toMatch(/OTP|OpenTripPlanner/);
  });

  it('describes every query parameter', () => {
    const parameters = operation().parameters as ParameterObject[];
    const names = parameters.map((parameter) => parameter.name);

    expect(names).toEqual(
      expect.arrayContaining([
        'from',
        'to',
        'time',
        'timePreference',
        'targetArrival',
        'modes',
        'routingPreference',
        'transitModes',
        'wheelchair',
        'limit',
      ]),
    );
    expect(names).not.toContain('maxWalkMeters');
    // No language behaviour yet: it will be added for every endpoint at once
    expect(names).not.toContain('accept-language');
    for (const parameter of parameters) {
      expect({
        name: parameter.name,
        description: parameter.description,
      }).toEqual({ name: parameter.name, description: expect.any(String) });
    }
  });

  it('makes the preferences optional and describes their values', () => {
    const parameters = operation().parameters as ParameterObject[];
    const find = (name: string) =>
      parameters.find((parameter) => parameter.name === name)!;

    for (const name of ['routingPreference', 'transitModes', 'wheelchair']) {
      expect(find(name).required).toBe(false);
      // What they mean for the door to door routes
      expect(find(name).description).toMatch(/`CAR`/);
      expect(find(name).description).toMatch(/`BIKE`/);
    }
    for (const value of Object.values(RoutingPreference)) {
      expect(find('routingPreference').description).toContain(`\`${value}\`:`);
    }
    for (const value of Object.values(AllowedTransitMode)) {
      expect(find('transitModes').description).toContain(`\`${value}\`:`);
    }
    expect(find('wheelchair').description).toContain(
      'Without accessibility data',
    );
  });

  it('describes every property of every response schema', () => {
    const schemas = document.components?.schemas ?? {};
    const names = Object.keys(schemas);

    expect(names).toEqual(
      expect.arrayContaining([
        'RoutesResponseDto',
        'RouteResponseDto',
        'NonTransitStretchResponseDto',
        'TransitStretchResponseDto',
        'PlaceResponseDto',
        'IntermediateStopResponseDto',
        'AlertResponseDto',
        'ArrivalEstimateResponseDto',
      ]),
    );
    const missing: string[] = [];
    for (const name of names) {
      const schema = schemas[name] as SchemaObject;
      for (const [property, value] of Object.entries(schema.properties ?? {})) {
        // A $ref carries no description of its own; the schema it points to does
        if (!isRef(value) && !value.description) {
          missing.push(`${name}.${property}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('lists every value of the enums with a description', () => {
    const schemas = document.components?.schemas ?? {};
    const alert = schemas.AlertResponseDto as SchemaObject;
    const effect = alert.properties?.effect as SchemaObject;

    // Every enum value appears in the description of its property
    for (const value of (effect.enum ?? []) as string[]) {
      expect(effect.description).toContain(`\`${value}\``);
    }
    const transit = schemas.TransitStretchResponseDto as SchemaObject;
    const mode = transit.properties?.transitMode as SchemaObject;
    for (const value of (mode.enum ?? []) as string[]) {
      expect(mode.description).toContain(`\`${value}\``);
    }
  });

  it('tells the stretch kinds apart by mode', () => {
    const route = document.components?.schemas
      ?.RouteResponseDto as SchemaObject;
    const stretches = route.properties?.stretches as SchemaObject;
    const items = stretches.items as SchemaObject;

    expect(items.oneOf).toHaveLength(2);
    expect(items.discriminator?.propertyName).toBe('mode');
    expect(Object.keys(items.discriminator?.mapping ?? {}).sort()).toEqual([
      'BIKE',
      'BIKE_SHARE',
      'CAR',
      'PUBLIC_TRANSPORT',
      'WALK',
    ]);
  });
});
