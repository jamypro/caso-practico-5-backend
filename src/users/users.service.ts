import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Rol } from '../common/enums/rol.enum';
import { User } from './user.entity';
import { UserResponseDto } from './dto/user-response.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  /** Perfil del usuario autenticado (GET /users/me). */
  async obtenerPerfil(userId: number): Promise<UserResponseDto> {
    const usuario = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.toResponseDto(usuario);
  }

  /** Listado general de usuarios (GET /users, solo ADMIN). */
  async listar(): Promise<UserResponseDto[]> {
    const usuarios = await this.usersRepository.find({
      order: { id: 'ASC' },
    });

    return usuarios.map((usuario) => this.toResponseDto(usuario));
  }

  /**
   * Asigna el rol ADMIN / USUARIO a un usuario (PATCH /users/:id/rol, ADMIN).
   * Regla: un ADMIN no puede quitarse el rol a sí mismo si es el único ADMIN.
   */
  async cambiarRol(
    id: number,
    rol: Rol,
    solicitanteId: number,
  ): Promise<UserResponseDto> {
    const usuario = await this.usersRepository.findOne({ where: { id } });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const seQuitaElRolASiMismo =
      usuario.id === solicitanteId && rol !== usuario.rol;

    if (seQuitaElRolASiMismo && usuario.rol === Rol.ADMIN) {
      const totalAdmins = await this.usersRepository.count({
        where: { rol: Rol.ADMIN },
      });

      if (totalAdmins <= 1) {
        throw new BadRequestException(
          'No puedes quitarte el rol ADMIN: eres el único administrador del sistema',
        );
      }
    }

    usuario.rol = rol;
    await this.usersRepository.save(usuario);

    return this.toResponseDto(usuario);
  }

  private toResponseDto(usuario: User): UserResponseDto {
    return {
      id: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol,
    };
  }
}
