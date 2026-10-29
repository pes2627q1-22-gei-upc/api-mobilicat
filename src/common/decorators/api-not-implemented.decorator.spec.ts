import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ApiOperation,
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import {
  ApiNotImplemented,
  flagNotImplemented,
} from './api-not-implemented.decorator';

@Controller()
class ExampleController {
  @Get('done')
  @ApiOperation({ summary: 'Done' })
  done() {}

  @Get('pending')
  @ApiNotImplemented()
  @ApiOperation({ summary: 'Pending' })
  pending() {}

  // Above ApiOperation, to check that the order does not matter
  @Get('pending-reversed')
  @ApiOperation({ summary: 'Pending reversed' })
  @ApiNotImplemented()
  pendingReversed() {}

  @Get('pending-no-summary')
  @ApiNotImplemented()
  pendingNoSummary() {}
}

describe('ApiNotImplemented', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ExampleController],
    }).compile();

    app = moduleRef.createNestApplication();
    document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    flagNotImplemented(document);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('prefixes the summary of marked routes and documents the 501', () => {
    const operation = document.paths['/pending'].get;

    expect(operation?.summary).toBe('🚧 Pending');
    expect(operation?.responses).toHaveProperty('501');
  });

  it('works whatever the decorator order', () => {
    expect(document.paths['/pending-reversed'].get?.summary).toBe(
      '🚧 Pending reversed',
    );
  });

  it('marks routes without a summary', () => {
    expect(document.paths['/pending-no-summary'].get?.summary).toBe('🚧');
  });

  it('leaves the other routes untouched', () => {
    const operation = document.paths['/done'].get;

    expect(operation?.summary).toBe('Done');
    expect(operation?.responses).not.toHaveProperty('501');
  });
});
