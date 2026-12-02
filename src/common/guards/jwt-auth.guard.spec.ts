import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '../enums/rol.enum';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';

describe('JwtAuthGuard', () => {
  const JWT_SECRET = 'secret-de-prueba';

  const registerStrategy = () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue(JWT_SECRET),
    } as unknown as ConfigService;
    // Instanciar la estrategia la registra en el singleton de passport.
    new JwtStrategy(configService);
  };

  const createContext = (authorization?: string) => {
    const request = {
      headers: authorization ? { authorization } : {},
    };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({}),
      }),
    } as unknown as ExecutionContext;
  };

  it('permite con un token válido y puebla request.user', async () => {
    registerStrategy();
    const jwtService = new JwtService({ secret: JWT_SECRET });
    const token = jwtService.sign({
      sub: 7,
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });

    const context = createContext(`Bearer ${token}`);
    const request = context.switchToHttp().getRequest();

    const result = await new JwtAuthGuard().canActivate(context);

    expect(result).toBe(true);
    expect(request.user).toEqual({
      userId: 7,
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
  });

  it('rechaza (401) cuando no hay token', async () => {
    registerStrategy();
    await expect(
      new JwtAuthGuard().canActivate(createContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza (401) con un token inválido', async () => {
    registerStrategy();
    await expect(
      new JwtAuthGuard().canActivate(createContext('Bearer token-invalido')),
    ).rejects.toThrow(UnauthorizedException);
  });
});
