import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import { UpdateRolDto } from './dto/update-rol.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener el perfil del usuario autenticado' })
  @ApiOkResponse({ type: UserResponseDto, description: 'Perfil propio' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  obtenerPerfil(@CurrentUser() user: UsuarioActual): Promise<UserResponseDto> {
    return this.usersService.obtenerPerfil(user.userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Listado general de usuarios (solo ADMIN)' })
  @ApiOkResponse({
    type: [UserResponseDto],
    description: 'Listado de usuarios registrados',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({ description: 'Se requiere rol ADMIN' })
  listar(): Promise<UserResponseDto[]> {
    return this.usersService.listar();
  }

  @Patch(':id/rol')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Asignar rol ADMIN o USUARIO a un usuario' })
  @ApiOkResponse({
    type: UserResponseDto,
    description: 'Usuario con el rol actualizado',
  })
  @ApiBadRequestResponse({
    description: 'Rol inválido o regla del único ADMIN',
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiForbiddenResponse({ description: 'Se requiere rol ADMIN' })
  @ApiNotFoundResponse({ description: 'Usuario no encontrado' })
  cambiarRol(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolDto,
    @CurrentUser() user: UsuarioActual,
  ): Promise<UserResponseDto> {
    return this.usersService.cambiarRol(id, dto.rol, user.userId);
  }
}
