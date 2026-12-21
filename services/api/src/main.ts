import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ALLOWED_HEADERS } from './cors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Unset WEB_ORIGIN must not fall through to the cors default of '*', so deny cross-origin instead.
  const origin = process.env.WEB_ORIGIN || false;
  app.enableCors({ origin, allowedHeaders: ALLOWED_HEADERS });
  await app.listen(process.env.PORT ?? 3000);
}

bootstrap();
