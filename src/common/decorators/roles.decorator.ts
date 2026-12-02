import { SetMetadata } from '@nestjs/common';
import { Rol } from '../enums/rol.enum';

export const ROLES_KEY = 'roles';

/**
 * Asigna a una ruta los roles permitidos. Se usa junto al RolesGuard.
 * Ejemplo: @Roles(Rol.ADMIN)
 */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);
