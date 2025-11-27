/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import cookieParser from 'cookie-parser';

describe('Authentication (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testUser = {
    email: 'test@example.com',
    password: 'Test123456',
    firstName: 'Test',
    lastName: 'User',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
      }),
    );

    await app.init();

    // Get Prisma service for database cleanup
    prisma = app.get<PrismaService>(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Clean database before each test
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();
  });

  describe('POST /auth/register', () => {
    it('should successfully register a new user', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send(testUser)
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty('message');
          expect(res.body.message).toBe('User registered successfully');
        });
    });

    it('should reject duplicate email registration', async () => {
      // Register user first time
      await request(app.getHttpServer()).post('/auth/register').send(testUser);

      // Try to register again with same email
      return request(app.getHttpServer())
        .post('/auth/register')
        .send(testUser)
        .expect(409) // Conflict
        .expect((res) => {
          expect(res.body.message).toBe('User already exists');
        });
    });

    it('should validate required fields', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'invalid' })
        .expect(400);
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      // Register user before login tests
      await request(app.getHttpServer()).post('/auth/register').send(testUser);
    });

    it('should successfully login with valid credentials', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200)
        .expect((res) => {
          // Check response body
          expect(res.body).toHaveProperty('accessToken');
          expect(res.body).toHaveProperty('user');
          expect(res.body.user.email).toBe(testUser.email);
          expect(res.body.user.firstName).toBe(testUser.firstName);
          expect(res.body.user.lastName).toBe(testUser.lastName);

          // Check refresh token cookie is set
          const cookies = res.headers['set-cookie'];
          expect(cookies).toBeDefined();
          const refreshTokenCookie = cookies.find((cookie: string) =>
            cookie.startsWith('refreshToken='),
          );
          expect(refreshTokenCookie).toBeDefined();
          expect(refreshTokenCookie).toContain('HttpOnly');
          expect(refreshTokenCookie).toContain('SameSite=Strict');
        });
    });

    it('should reject invalid credentials', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'WrongPassword',
        })
        .expect(401)
        .expect((res) => {
          expect(res.body.message).toBe('Invalid credentials');
        });
    });

    it('should reject non-existent user', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'password',
        })
        .expect(401);
    });
  });

  describe('POST /auth/refresh', () => {
    let refreshTokenCookie: string;

    beforeEach(async () => {
      // Register and login to get refresh token
      await request(app.getHttpServer()).post('/auth/register').send(testUser);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      // Extract refresh token cookie
      const cookies = loginRes.headers['set-cookie'];
      refreshTokenCookie = cookies.find((cookie: string) =>
        cookie.startsWith('refreshToken='),
      );
    });

    it('should successfully refresh tokens with valid cookie', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(200);

      // Check new access token
      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('user');

      // Check new refresh token cookie is set
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const newRefreshTokenCookie = cookies.find((cookie: string) =>
        cookie.startsWith('refreshToken='),
      );
      expect(newRefreshTokenCookie).toBeDefined();
    });

    it('should reject request without refresh token cookie', () => {
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .expect(401)
        .expect((res) => {
          expect(res.body.message).toBe('Refresh token not found');
        });
    });

    it('should reject request with invalid refresh token', () => {
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', 'refreshToken=invalid_token')
        .expect(401);
    });

    it('should rotate refresh tokens (old token becomes invalid)', async () => {
      // First refresh - should succeed
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(200);

      // Second refresh with old cookie - should fail
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(401);
    });
  });

  describe('POST /auth/logout', () => {
    let refreshTokenCookie: string;

    beforeEach(async () => {
      // Register and login
      await request(app.getHttpServer()).post('/auth/register').send(testUser);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      refreshTokenCookie = loginRes.headers['set-cookie'].find(
        (cookie: string) => cookie.startsWith('refreshToken='),
      );
    });

    it('should successfully logout and clear cookie', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Cookie', refreshTokenCookie)
        .expect(200);

      expect(res.body.message).toBe('Logged out successfully');

      // Check cookie is cleared
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const clearedCookie = cookies.find((cookie: string) =>
        cookie.startsWith('refreshToken='),
      );
      expect(clearedCookie).toContain('Expires=');
    });

    it('should handle logout without cookie gracefully', () => {
      return request(app.getHttpServer())
        .post('/auth/logout')
        .expect(200)
        .expect((res) => {
          expect(res.body.message).toBe('Logged out successfully');
        });
    });

    it('should invalidate refresh token in database', async () => {
      await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Cookie', refreshTokenCookie);

      // Try to use the same refresh token - should fail
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(401);
    });
  });

  describe('POST /auth/logout-all', () => {
    let accessToken: string;
    let refreshTokenCookie: string;

    beforeEach(async () => {
      // Register and login
      await request(app.getHttpServer()).post('/auth/register').send(testUser);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      accessToken = loginRes.body.accessToken;
      refreshTokenCookie = loginRes.headers['set-cookie'].find(
        (cookie: string) => cookie.startsWith('refreshToken='),
      );
    });

    it('should successfully logout from all devices', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.message).toBe('Logged out from all devices');

      // Check cookie is cleared
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
    });

    it('should require authentication', () => {
      return request(app.getHttpServer()).post('/auth/logout-all').expect(401);
    });

    it('should revoke all refresh tokens for user', async () => {
      // Login again to create second session
      const secondLoginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      const secondRefreshCookie = secondLoginRes.headers['set-cookie'].find(
        (cookie: string) => cookie.startsWith('refreshToken='),
      );

      // Logout all
      await request(app.getHttpServer())
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken}`);

      // Both refresh tokens should be invalid
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(401);

      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', secondRefreshCookie)
        .expect(401);
    });
  });

  describe('Protected Routes', () => {
    let accessToken: string;

    beforeEach(async () => {
      // Register and login
      await request(app.getHttpServer()).post('/auth/register').send(testUser);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      accessToken = loginRes.body.accessToken;
    });

    it('should access protected route with valid token', () => {
      return request(app.getHttpServer())
        .post('/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
    });

    it('should reject access without token', () => {
      return request(app.getHttpServer()).post('/auth/logout-all').expect(401);
    });

    it('should reject access with invalid token', () => {
      return request(app.getHttpServer())
        .post('/auth/logout-all')
        .set('Authorization', 'Bearer invalid_token')
        .expect(401);
    });

    it('should reject access with malformed authorization header', () => {
      return request(app.getHttpServer())
        .post('/auth/logout-all')
        .set('Authorization', accessToken) // Missing "Bearer " prefix
        .expect(401);
    });
  });
});
