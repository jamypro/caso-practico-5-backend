import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Rol } from '../common/enums/rol.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { UsuarioActual } from '../common/interfaces/usuario-actual.interface';
import { AccountsService } from './accounts.service';
import {
  AccountMeResponseDto,
  AccountResponseDto,
} from './dto/account-response.dto';

@ApiTags('Accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({
    type: AccountMeResponseDto,
    description: 'Saldo e información de la cuenta del usuario autenticado',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  obtenerCuentaPropia(@CurrentUser() user: UsuarioActual) {
    return this.accountsService.obtenerCuentaDelUsuario(user.userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMIN)
  @ApiOkResponse({
    type: [AccountResponseDto],
    description: 'Listado administrativo de cuentas',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({ description: 'Se requiere rol ADMIN' })
  listar() {
    return this.accountsService.listar();
  }
}
