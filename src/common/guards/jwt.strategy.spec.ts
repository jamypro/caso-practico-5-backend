import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '../enums/rol.enum';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const JWT_SECRET = 'secret-de-prueba';

  const createStrategy = () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue(JWT_SECRET),
    } as unknown as ConfigService;
    return new JwtStrategy(configService);
  };

  it('valida un JWT firmado y mapea { sub, email, rol } a request.user', () => {
    const jwtService = new JwtService({ secret: JWT_SECRET });
    const token = jwtService.sign({
      sub: 1,
      email: 'usuario@example.com',
      rol: Rol.USUARIO,
    });

    const payload = jwtService.verify(token) as {
      sub: number;
      email: string;
      rol: Rol;
    };

    expect(createStrategy().validate(payload)).toEqual({
      userId: 1,
      email: 'usuario@example.com',
      rol: Rol.USUARIO,
    });
  });

  it('usa JWT_SECRET del ConfigService como secretOrKey', () => {
    const getOrThrow = jest.fn().mockReturnValue(JWT_SECRET);
    const configService = { getOrThrow } as unknown as ConfigService;

    new JwtStrategy(configService);

    expect(getOrThrow).toHaveBeenCalledWith('JWT_SECRET');
  });
});
