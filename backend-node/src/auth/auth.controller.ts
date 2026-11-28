import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CurrentUser } from './jwt-auth.guard';
import { Public } from './decorators';
import type { AuthUser } from './password';
import { ChangePasswordRequest, LoginRequest, type AuthResponse, type MeResponse } from './dto';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() request: LoginRequest): Promise<AuthResponse> {
    return this.authService.login(request.email, request.password);
  }

  /** Exchanges a still-valid token for a new one so a long shift does not end in a 401. */
  @Post('refresh')
  @HttpCode(200)
  refresh(@CurrentUser() user: AuthUser): Promise<AuthResponse> {
    return this.authService.refresh(user);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() request: ChangePasswordRequest,
  ): Promise<void> {
    await this.authService.changePassword(user.id, request);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): MeResponse {
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }
}
