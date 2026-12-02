import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Rol } from '../enums/rol.enum';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;

  const createContext = (user?: { rol?: Rol }, roles?: Rol[]) => {
    const handler = {};
    if (roles) {
      Reflect.defineMetadata(ROLES_KEY, roles, handler);
    }
    return {
      getHandler: () => handler,
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    guard = new RolesGuard(new Reflector());
  });

  it('permite cuando no hay roles requeridos', () => {
    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('permite cuando el usuario tiene el rol requerido', () => {
    const context = createContext({ rol: Rol.ADMIN }, [Rol.ADMIN]);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('deniega (403) cuando el rol es insuficiente', () => {
    const context = createContext({ rol: Rol.USUARIO }, [Rol.ADMIN]);
    expect(guard.canActivate(context)).toBe(false);
  });

  it('deniega (403) cuando no hay usuario autenticado', () => {
    const context = createContext(undefined, [Rol.ADMIN]);
    expect(guard.canActivate(context)).toBe(false);
  });
});
