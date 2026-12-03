import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { AccountsService } from '../accounts/accounts.service';
import { Rol } from '../common/enums/rol.enum';
import {
  USUARIO_REGISTRADO,
  UsuarioRegistradoEvent,
} from '../common/events/eventos';
import { User } from '../users/user.entity';
import {
  LoginResponseDto,
  RegisterResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly accountsService: AccountsService,
    private readonly jwtService: JwtService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Registra un usuario con rol USUARIO y crea su cuenta con saldo 0 dentro de
   * UNA misma transacción. Si la cuenta falla, TypeORM revierte también el
   * usuario. El evento `usuario.registrado` se emite DESPUÉS del COMMIT
   * (regla 2 de AGENTS.md): un fallo en un listener nunca revierte el registro.
   */
  async register(dto: RegisterDto): Promise<RegisterResponseDto> {
    const email = this.normalizarEmail(dto.email);

    const existente = await this.usersRepository.findOne({ where: { email } });
    if (existente) {
      throw new ConflictException('Ya existe un usuario con ese email');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const resultado = await this.dataSource.transaction(async (manager) => {
      const usersRepo = manager.getRepository(User);
      const usuarioGuardado = await usersRepo.save(
        usersRepo.create({
          nombre: dto.nombre.trim(),
          email,
          password: passwordHash,
          rol: Rol.USUARIO,
        }),
      );

      const cuenta = await this.accountsService.crearCuentaParaUsuario(
        manager,
        usuarioGuardado.id,
      );

      return {
        id: usuarioGuardado.id,
        nombre: usuarioGuardado.nombre,
        email: usuarioGuardado.email,
        rol: usuarioGuardado.rol,
        numeroCuenta: cuenta.numeroCuenta,
        saldo: cuenta.saldo,
      };
    });

    // Después del COMMIT, nunca dentro de la transacción.
    const evento: UsuarioRegistradoEvent = {
      userId: resultado.id,
      nombre: resultado.nombre,
      email: resultado.email,
      numeroCuenta: resultado.numeroCuenta,
    };
    this.eventEmitter.emit(USUARIO_REGISTRADO, evento);

    return resultado;
  }

  /** Valida credenciales con bcrypt.compare y devuelve un JWT firmado. */
  async login(dto: LoginDto): Promise<LoginResponseDto> {
    const email = this.normalizarEmail(dto.email);

    const usuario = await this.usersRepository.findOne({ where: { email } });
    if (!usuario) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const coincide = await bcrypt.compare(dto.password, usuario.password);
    if (!coincide) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const payload = { sub: usuario.id, email: usuario.email, rol: usuario.rol };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken };
  }

  private normalizarEmail(email: string): string {
    return email.trim().toLowerCase();
  }
}
