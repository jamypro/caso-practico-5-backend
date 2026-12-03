import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

/** Cuerpo de POST /auth/login. */
export class LoginDto {
  @ApiProperty({
    example: 'ana@example.com',
    description: 'Correo electrónico registrado',
  })
  @IsEmail({}, { message: 'El email no es válido' })
  email: string;

  @ApiProperty({
    example: 'claveSegura123',
    description: 'Contraseña de la cuenta',
  })
  @IsString({ message: 'La contraseña debe ser texto' })
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  password: string;
}
