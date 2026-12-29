import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
describe('HealthController', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication(); app.setGlobalPrefix('api/v1'); await app.init();
  });
  afterAll(async () => app?.close());
  it('returns liveness and database readiness over HTTP', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200).expect(({body}) => expect(body.status).toBe('ok'));
    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200).expect(({body}) => expect(body.status).toBe('ready'));
  });
});
