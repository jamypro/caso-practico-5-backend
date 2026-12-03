import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtPayload } from '../common/guards/jwt.strategy';
import { SaldoActualizadoPayload } from './saldo-actualizado.interface';
import {
  EVENTO_ERROR_AUTORIZACION,
  EVENTO_SALDO_ACTUALIZADO,
  salaDeUsuario,
} from './websockets.constants';

/**
 * Gateway Socket.io (RF-01 / HU-01).
 *
 * El handshake valida el token JWT que viaja en `socket.handshake.auth.token`.
 * La sala privada `user_{sub}` sale SOLO del `sub` del token: ningún cliente
 * puede elegirla ni unirse a salas de otros usuarios.
 *
 * La configuración de CORS (misma lista que la API REST) se aplica mediante
 * `SocketIoAdapter` en `main.ts` (RNF-02).
 */
@WebSocketGateway()
export class PayFlowGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(PayFlowGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly jwtService: JwtService) {}

  afterInit(server: Server): void {
    // Middleware de handshake: autoriza y asigna la sala privada del usuario.
    server.use((socket, next) => {
      const token = socket.handshake.auth?.token as string | undefined;

      try {
        const payload = this.jwtService.verify<JwtPayload>(token ?? '');
        socket.data.userId = payload.sub;
        socket.join(salaDeUsuario(payload.sub));
        next();
      } catch (error) {
        this.logger.warn(
          `Conexión rechazada por token ausente, inválido o expirado: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        socket.emit(EVENTO_ERROR_AUTORIZACION, {
          mensaje: 'No autorizado: token ausente, inválido o expirado',
        });
        socket.disconnect(true);
        next(new Error('No autorizado'));
      }
    });
  }

  handleConnection(socket: Socket): void {
    const userId = socket.data.userId as number | undefined;
    this.logger.log(
      `Socket conectado en la sala ${userId !== undefined ? salaDeUsuario(userId) : '(sin sala)'}`,
    );
  }

  handleDisconnect(socket: Socket): void {
    this.logger.log(`Socket desconectado (${socket.id})`);
  }

  /**
   * Emite `saldo_actualizado` SOLO a la sala del usuario indicado. Si no hay
   * sockets en esa sala, Socket.io no hace nada y no lanza error.
   */
  emitirSaldoActualizado(
    userId: number,
    payload: SaldoActualizadoPayload,
  ): void {
    this.server
      .to(salaDeUsuario(userId))
      .emit(EVENTO_SALDO_ACTUALIZADO, payload);
  }
}
