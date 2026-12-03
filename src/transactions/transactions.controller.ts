import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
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
import { HistorialResponseDto } from './dto/historial-response.dto';
import { PaginacionDto } from './dto/paginacion.dto';
import { RetiroDto } from './dto/retiro.dto';
import { TransaccionDetalleDto } from './dto/transaccion-detalle.dto';
import { TransaccionResponseDto } from './dto/transaccion-response.dto';
import { TransferenciaDto } from './dto/transferencia.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post('deposito')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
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
  @Throttle({ default: { limit: 10, ttl: 60000 } })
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
  @Throttle({ default: { limit: 10, ttl: 60000 } })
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

  @Get('historial')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Historial de movimientos propios (paginado, fecha descendente)',
  })
  @ApiOkResponse({
    type: HistorialResponseDto,
    description: 'Movimientos donde la cuenta del usuario es origen o destino',
  })
  @ApiBadRequestResponse({ description: 'Parámetros de paginación inválidos' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiNotFoundResponse({ description: 'No existe una cuenta para este usuario' })
  historial(
    @CurrentUser() user: UsuarioActual,
    @Query() paginacion: PaginacionDto,
  ): Promise<HistorialResponseDto> {
    return this.transactionsService.historial(
      user.userId,
      paginacion.page,
      paginacion.limit,
    );
  }

  @Get(':referencia')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener un comprobante por su referencia' })
  @ApiOkResponse({
    type: TransaccionDetalleDto,
    description: 'Detalle del comprobante (participante o ADMIN)',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({
    description: 'No participa en la transacción y no es ADMIN',
  })
  @ApiNotFoundResponse({ description: 'Comprobante no encontrado' })
  obtenerComprobante(
    @Param('referencia') referencia: string,
    @CurrentUser() user: UsuarioActual,
  ): Promise<TransaccionDetalleDto> {
    return this.transactionsService.obtenerComprobante(
      user.userId,
      user.rol,
      referencia,
    );
  }
}
