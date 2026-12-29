import { Body, Controller, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './auth.dto';
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}
  private setCookies(res: Response, result: any) {
    const secure = process.env.NODE_ENV === 'production';
    res.cookie('access_token', result.accessToken, { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 15 * 60 * 1000 });
    res.cookie('refresh_token', result.refreshToken, { httpOnly: true, secure, sameSite: 'strict', path: '/api/v1/auth', maxAge: 30 * 86400000 });
    const safe = { ...result };
    delete safe.accessToken;
    delete safe.refreshToken;
    return safe;
  }
  @Post('register') async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) { return this.setCookies(res, await this.auth.register(dto)); }
  @Post('login') async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) { return this.setCookies(res, await this.auth.login(dto)); }
  @Post('refresh') async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.refresh_token;
    if (!token) throw new UnauthorizedException('Refresh token is required');
    return this.setCookies(res, await this.auth.refresh(token));
  }
  @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (req.cookies?.refresh_token) await this.auth.logout(req.cookies.refresh_token);
    res.clearCookie('access_token', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
    res.clearCookie('refresh_token', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/v1/auth' });
    return { ok: true };
  }
}
