import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';
import crypto from 'crypto';

export interface TokenPayload {
  sub: string;
  email: string;
  type: 'access' | 'refresh';
  jti?: string;
}

@Injectable()
export class TokenService {
  constructor(
    private configService: ConfigService,
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  generateAccessToken(userId: string, email: string) {
    const payload: TokenPayload = {
      sub: userId,
      email,
      type: 'access',
    };

    return this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.getOrThrow<string>('JWT_ACCESS_EXPIRES_IN'),
    } as JwtSignOptions);
  }

  generateRefreshToken(userId: string, email: string) {
    const payload: TokenPayload = {
      sub: userId,
      email,
      type: 'refresh',
      jti: crypto.randomUUID(),
    };

    return this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.getOrThrow<string>(
        'JWT_REFRESH_EXPIRES_IN',
      ),
    } as JwtSignOptions);
  }

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async storeRefreshToken(userId: string, token: string) {
    const hashedToken = this.hashToken(token);
    const expiresIn = this.configService.getOrThrow<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );
    const expiresAt = new Date();
    if (expiresIn.endsWith('d')) {
      const days = parseInt(expiresIn);
      expiresAt.setDate(expiresAt.getDate() + days);
    } else if (expiresIn.endsWith('h')) {
      const hours = parseInt(expiresIn);
      expiresAt.setHours(expiresAt.getHours() + hours);
    } else if (expiresIn.endsWith('m')) {
      const minutes = parseInt(expiresIn);
      expiresAt.setMinutes(expiresAt.getMinutes() + minutes);
    }

    await this.prisma.refreshToken.create({
      data: {
        token: hashedToken,
        userId,
        expiresAt,
      },
    });
  }

  async verifyRefreshToken(token: string) {
    try {
      const payload = this.jwtService.verify<TokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });

      if (payload.type !== 'refresh') {
        throw new Error('Invalid token type');
      }

      const hashedToken = this.hashToken(token);
      const storedToken = await this.prisma.refreshToken.findUnique({
        where: {
          token: hashedToken,
        },
      });

      if (!storedToken) {
        throw new Error('Token not found in database');
      }

      if (storedToken.isRevoked) {
        throw new Error('Token is revoked');
      }

      if (storedToken.expiresAt < new Date()) {
        throw new Error('Token has expired');
      }

      return payload.sub;
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token', error);
    }
  }

  async deleteRefreshToken(token: string) {
    const hashedToken = this.hashToken(token);
    await this.prisma.refreshToken.deleteMany({
      where: {
        token: hashedToken,
      },
    });
  }

  async revokeAllUserTokens(userId: string) {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
      },
      data: {
        isRevoked: true,
      },
    });
  }

  async deleteExpiredTokens() {
    await this.prisma.refreshToken.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }

  async getUserSession(userId: string) {
    return await this.prisma.refreshToken.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: {
          gt: new Date(),
        },
      },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
