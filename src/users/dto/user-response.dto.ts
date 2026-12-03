import { ApiProperty } from '@nestjs/swagger';
import { Rol } from '../../common/enums/rol.enum';

/**
 * Respuesta de perfil/listado de usuario. Nunca incluye el campo `password`
 * (regla 7 de AGENTS.md): se construye explícitamente a partir de la entidad.
 */
export class UserResponseDto {
  @ApiProperty({ example: 1, description: 'id del usuario' })
  id: number;

  @ApiProperty({ example: 'Ana Martínez', description: 'Nombre del titular' })
  nombre: string;

  @ApiProperty({ example: 'ana@example.com', description: 'Correo electrónico' })
  email: string;

  @ApiProperty({ enum: Rol, example: Rol.USUARIO, description: 'Rol asignado' })
  rol: Rol;
}
