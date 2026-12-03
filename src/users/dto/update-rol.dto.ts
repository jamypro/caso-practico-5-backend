import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { Rol } from '../../common/enums/rol.enum';

/** Cuerpo de PATCH /users/:id/rol. */
export class UpdateRolDto {
  @ApiProperty({
    enum: Rol,
    example: Rol.ADMIN,
    description: 'Rol a asignar (ADMIN o USUARIO)',
  })
  @IsEnum(Rol, { message: 'El rol debe ser ADMIN o USUARIO' })
  rol: Rol;
}
