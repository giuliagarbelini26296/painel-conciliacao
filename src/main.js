require('reflect-metadata');
const { randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');
const { BadRequestException, Body, Controller, Get, Module, Post } = require('@nestjs/common');
const { reconcile } = require('./domain');
const { demoSource, databaseSource } = require('./sources');

function validDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function bootstrap() {
  const mode = process.env.DATA_MODE || 'demo';
  if (!['demo', 'database'].includes(mode)) throw new Error('DATA_MODE deve ser demo ou database.');
  const source = mode === 'database' ? await databaseSource(process.env) : demoSource();

  class ReconciliationController {
    config() {
      return { mode, sampleDate: mode === 'demo' ? '2026-11-30' : null };
    }

    async run(body) {
      const { from, to } = body ?? {};
      if (!validDate(from) || !validDate(to) || from > to) {
        throw new BadRequestException('Escolha um período válido para conciliar.');
      }
      const [orders, payments] = await source.read(from, to);
      const result = { id: randomUUID(), ranAt: new Date().toISOString(), from, to,
        ...reconcile(orders, payments) };
      await source.save(result);
      return result;
    }

    history() {
      return source.history();
    }

    onApplicationShutdown() {
      return source.close?.();
    }
  }

  // Aplicação explícita dos decorators do NestJS para executar com JavaScript puro.
  const routes = ReconciliationController.prototype;
  Get('config')(routes, 'config', Object.getOwnPropertyDescriptor(routes, 'config'));
  Get('history')(routes, 'history', Object.getOwnPropertyDescriptor(routes, 'history'));
  Body()(routes, 'run', 0);
  Post('runs')(routes, 'run', Object.getOwnPropertyDescriptor(routes, 'run'));
  Controller('api')(ReconciliationController);

  class AppModule {}
  Module({ controllers: [ReconciliationController] })(AppModule);
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.useStaticAssets(join(__dirname, '../out'), { index: 'index.html' });
  await app.listen(Number(process.env.PORT || 3017), '127.0.0.1');
}

bootstrap().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
