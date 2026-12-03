import { ApiProperty } from '@nestjs/swagger';

/** Respuesta de GET /accounts/me: saldo e información de la cuenta propia. */
export class AccountMeResponseDto {
  @ApiProperty({ example: '3182947561', description: 'Número de cuenta (10 dígitos)' })
  numeroCuenta: string;

  @ApiProperty({ example: 50000, description: 'Saldo actual (DECIMAL(15,2))' })
  saldo: number;
}

/** Elemento del listado administrativo de GET /accounts. */
export class AccountResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 7, description: 'id del usuario titular' })
  userId: number;

  @ApiProperty({ example: '3182947561' })
  numeroCuenta: string;

  @ApiProperty({ example: 50000 })
  saldo: number;
}
