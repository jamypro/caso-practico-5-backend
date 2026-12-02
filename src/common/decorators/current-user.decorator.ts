import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Inyecta el usuario autenticado (payload del JWT) leído de `request.user`.
 * El AuthGuard (JWT) es quien puebla `request.user` en la siguiente fase.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
