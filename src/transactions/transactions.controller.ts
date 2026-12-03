import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Rol } from '../common/enums/rol.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { UsuarioActual } from '../common/interfaces/usuario-actual.interface';
import { DepositoDto } from './dto/deposito.dto';
import { RetiroDto } from './dto/retiro.dto';
import { TransaccionResponseDto } from './dto/transaccion-response.dto';
import { TransferenciaDto } from './dto/transferencia.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post('deposito')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Depositar dinero a una cuenta (solo ADMIN)' })
  @ApiCreatedResponse({
    type: TransaccionResponseDto,
    description: 'Depósito aplicado correctamente',
  })
  @ApiBadRequestResponse({ description: 'Monto inválido' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({ description: 'Se requiere rol ADMIN' })
  @ApiNotFoundResponse({ description: 'Cuenta destino no encontrada' })
  depositar(
    @Body() dto: DepositoDto,
    @CurrentUser() user: UsuarioActual,
  ): Promise<TransaccionResponseDto> {
    return this.transactionsService.depositar(user.userId, dto);
  }

  @Post('retiro')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.USUARIO)
  @ApiOperation({ summary: 'Retirar dinero de la cuenta propia (solo USUARIO)' })
  @ApiCreatedResponse({
    type: TransaccionResponseDto,
    description: 'Retiro aplicado correctamente',
  })
  @ApiBadRequestResponse({ description: 'Monto inválido o saldo insuficiente' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({ description: 'Se requiere rol USUARIO' })
  @ApiNotFoundResponse({ description: 'Cuenta propia no encontrada' })
  retirar(
    @Body() dto: RetiroDto,
    @CurrentUser() user: UsuarioActual,
  ): Promise<TransaccionResponseDto> {
    return this.transactionsService.retirar(user.userId, dto);
  }

  @Post('transferencia')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Transferir dinero a otra cuenta (autenticado)' })
  @ApiCreatedResponse({
    type: TransaccionResponseDto,
    description: 'Transferencia aplicada correctamente',
  })
  @ApiBadRequestResponse({
    description: 'Monto inválido, saldo insuficiente o auto-transferencia',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiNotFoundResponse({ description: 'Cuenta destino no encontrada' })
  transferir(
    @Body() dto: TransferenciaDto,
    @CurrentUser() user: UsuarioActual,
  ): Promise<TransaccionResponseDto> {
    return this.transactionsService.transferir(user.userId, dto);
  }
}
