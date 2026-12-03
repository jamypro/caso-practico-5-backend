import { Rol } from '../enums/rol.enum';

/**
 * Forma de `request.user` poblada por JwtStrategy.validate tras validar el JWT.
 * Es lo que devuelve el decorador @CurrentUser().
 */
export interface UsuarioActual {
  userId: number;
  email: string;
  rol: Rol;
}
