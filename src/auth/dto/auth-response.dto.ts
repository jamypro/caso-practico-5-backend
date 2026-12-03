import { ApiProperty } from '@nestjs/swagger';
import { Rol } from '../../common/enums/rol.enum';

/** Respuesta de POST /auth/register. Nunca incluye la contraseña. */
export class RegisterResponseDto {
  @ApiProperty({ example: 1, description: 'id del usuario creado' })
  id: number;

  @ApiProperty({ example: 'Ana Martínez' })
  nombre: string;

  @ApiProperty({ example: 'ana@example.com' })
  email: string;

  @ApiProperty({ enum: Rol, example: Rol.USUARIO })
  rol: Rol;

  @ApiProperty({
    example: '3182947561',
    description: 'Número de cuenta creado (10 dígitos)',
  })
  numeroCuenta: string;

  @ApiProperty({ example: 0, description: 'Saldo inicial de la cuenta' })
  saldo: number;
}

/** Respuesta de POST /auth/login. */
export class LoginResponseDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'Token JWT de acceso firmado',
  })
  accessToken: string;
}
