import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { EnvironmentVariables } from '../config/env.validation';
import {
  flagNotImplemented,
  NOT_IMPLEMENTED_MARK,
} from './decorators/api-not-implemented.decorator';
import { SocketIoAdapter } from './socket-io.adapter';

export const SWAGGER_PATH = 'docs';

/**
 * Global HTTP setup shared by `main.ts` and the e2e tests, so both exercise
 * the same application.
 */
export function setupApp(app: INestApplication): void {
  const config =
    app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);

  const corsOrigins = config.get('CORS_ORIGINS', { infer: true });
  app.enableCors({ origin: corsOrigins });
  // The gateways (the chat) accept the same origins
  app.useWebSocketAdapter(new SocketIoAdapter(app, corsOrigins));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Mobilicat API')
        .setDescription(
          'Mobility API for Catalonia.\n\n' +
            `Routes marked ${NOT_IMPLEMENTED_MARK} are not implemented yet ` +
            'and answer 501.',
        )
        // Routes with @Auth() take the access token from POST /auth/login
        .addBearerAuth()
        .build(),
    );
    flagNotImplemented(document);
    // Serves the UI at /docs and the OpenAPI JSON at /docs-json.
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }
}
