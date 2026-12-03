import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length, MinLength } from 'class-validator';

/**
 * Cuerpo de POST /auth/register.
 * Los mensajes de validación están en español.
 */
export class RegisterDto {
  @ApiProperty({
    example: 'Ana Martínez',
    description: 'Nombre del titular (entre 2 y 100 caracteres)',
    minLength: 2,
    maxLength: 100,
  })
  @IsString({ message: 'El nombre debe ser texto' })
  @Length(2, 100, { message: 'El nombre debe tener entre 2 y 100 caracteres' })
  nombre: string;

  @ApiProperty({
    example: 'ana@example.com',
    description: 'Correo electrónico válido y único',
  })
  @IsEmail({}, { message: 'El email no es válido' })
  email: string;

  @ApiProperty({
    example: 'claveSegura123',
    description: 'Contraseña (mínimo 8 caracteres)',
    minLength: 8,
  })
  @IsString({ message: 'La contraseña debe ser texto' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  password: string;
}
