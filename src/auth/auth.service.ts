import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import { TokenService } from './token/token.service';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';
import { AuthResponseDto } from './dto/auth-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private tokenService: TokenService,
  ) {}

  async register(registerDto: RegisterDto) {
    const isUserExist = await this.userService.findByEmail(registerDto.email);
    if (isUserExist) {
      throw new ConflictException('User already exists');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    await this.userService.create({
      email: registerDto.email,
      password: hashedPassword,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
    });

    return {
      message: 'User registered successfully',
    };
  }

  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.userService.findByEmail(loginDto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const accessToken = this.tokenService.generateAccessToken(
      user.id,
      user.email,
    );

    const refreshToken = this.tokenService.generateRefreshToken(
      user.id,
      user.email,
    );

    await this.tokenService.storeRefreshToken(user.id, refreshToken);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
      },
    };
  }

  async refresh(refreshTokenDto: RefreshTokenDto) {
    const { refreshToken } = refreshTokenDto;

    let userId: string;
    try {
      userId = await this.tokenService.verifyRefreshToken(refreshToken);
    } catch (error) {
      console.log(error);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    await this.tokenService.deleteRefreshToken(refreshToken);

    const newAccessToken = this.tokenService.generateAccessToken(
      user.id,
      user.email,
    );

    const newRefreshToken = this.tokenService.generateRefreshToken(
      user.id,
      user.email,
    );

    await this.tokenService.storeRefreshToken(user.id, newRefreshToken);

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
      },
    };
  }

  async logout(refreshToken: string) {
    await this.tokenService.deleteRefreshToken(refreshToken);
  }

  async logoutAll(userId: string) {
    await this.tokenService.revokeAllUserTokens(userId);
  }

  async validateUser(userId: string) {
    return this.userService.findById(userId);
  }
}
