import { INestApplication } from '@nestjs/common';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { io, Socket as ClientSocket } from 'socket.io-client';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import { TRANSACCION_COMPLETADA } from '../common/events/eventos';
import type { TransaccionCompletadaEvent } from '../common/events/eventos';
import { PayFlowGateway } from './payflow.gateway';
import {
  EVENTO_SALDO_ACTUALIZADO,
  salaDeUsuario,
} from './websockets.constants';
import { WebsocketsService } from './websockets.service';

const SECRETO = 'secreto-de-prueba-websockets';

interface SaldoRecibido {
  tipo: string;
  monto: string;
  referencia: string;
  nuevoSaldo: string;
  fecha: string;
}

describe('Websockets (RF-01 / RF-02)', () => {
  let app: INestApplication;
  let eventEmitter: EventEmitter2;
  let jwtService: JwtService;
  let url: string;

  const sockets: ClientSocket[] = [];

  const firmarToken = (sub: number, expiresIn?: number): string =>
    jwtService.sign(
      { sub, email: `usuario${sub}@example.com`, rol: 'USUARIO' },
      expiresIn !== undefined ? { expiresIn } : undefined,
    );

  const conectar = (token?: string): Promise<ClientSocket> => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: token ? { token } : undefined,
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (error) => reject(error));
    });
  };

  const conectarEsperandoRechazo = (token?: string): Promise<unknown> => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: token ? { token } : undefined,
    });
    sockets.push(socket);

    return new Promise((resolve) => {
      let conectado = false;
      socket.on('connect', () => {
        conectado = true;
      });
      socket.on('connect_error', () => resolve({ conectado, socket }));
    });
  };

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: SECRETO,
          signOptions: { expiresIn: '1h' },
        }),
        EventEmitterModule.forRoot(),
      ],
      providers: [PayFlowGateway, WebsocketsService],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');

    eventEmitter = app.get(EventEmitter2);
    jwtService = app.get(JwtService);

    const address = app.getHttpServer().address() as { port: number };
    url = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    for (const socket of sockets) {
      socket.close();
    }
    await app.close();
  });

  describe('RF-01: autenticación y salas privadas (HU-01)', () => {
    it('un socket con token válido se conecta y queda en su sala privada', async () => {
      const socket = await conectar(firmarToken(10));

      expect(socket.connected).toBe(true);

      const gateway = app.get(PayFlowGateway);
      const rooms = gateway.server.sockets.adapter.rooms;
      expect(rooms.has(salaDeUsuario(10))).toBe(true);

      socket.close();
    });

    it('un socket sin token se desconecta', async () => {
      const resultado = (await conectarEsperandoRechazo()) as {
        conectado: boolean;
        socket: ClientSocket;
      };

      expect(resultado.conectado).toBe(false);
      expect(resultado.socket.connected).toBe(false);

      resultado.socket.close();
    });

    it('un socket con token expirado se desconecta', async () => {
      const token = firmarToken(11, -10);
      const resultado = (await conectarEsperandoRechazo(token)) as {
        conectado: boolean;
        socket: ClientSocket;
      };

      expect(resultado.conectado).toBe(false);
      expect(resultado.socket.connected).toBe(false);

      resultado.socket.close();
    });
  });

  describe('RF-02: saldo_actualizado al destinatario (HU-02)', () => {
    it('una transferencia de A a B solo llega a B con el payload exacto', async () => {
      const socketA = await conectar(firmarToken(100));
      const socketB = await conectar(firmarToken(200));

      let recibioA = false;
      socketA.on(EVENTO_SALDO_ACTUALIZADO, () => {
        recibioA = true;
      });

      const recibidoB = new Promise<SaldoRecibido>((resolve) => {
        socketB.on(EVENTO_SALDO_ACTUALIZADO, (payload: SaldoRecibido) =>
          resolve(payload),
        );
      });

      const evento: TransaccionCompletadaEvent = {
        referencia: 'PF-2026-000123',
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: '50000.00',
        fecha: new Date('2026-11-29T10:00:00.000Z'),
        ejecutadoPor: 100,
        origen: {
          userId: 100,
          nombre: 'Usuario A',
          email: 'usuario100@example.com',
          cuentaId: 1,
          saldoResultante: '50000.00',
        },
        destino: {
          userId: 200,
          nombre: 'Usuario B',
          email: 'usuario200@example.com',
          cuentaId: 2,
          saldoResultante: '150000.00',
        },
      };

      eventEmitter.emit(TRANSACCION_COMPLETADA, evento);

      const payload = await recibidoB;

      // El payload tiene EXACTAMENTE las propiedades esperadas.
      expect(Object.keys(payload).sort()).toEqual(
        ['fecha', 'monto', 'nuevoSaldo', 'referencia', 'tipo'].sort(),
      );
      expect(payload).toEqual({
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: '50000.00',
        referencia: 'PF-2026-000123',
        nuevoSaldo: '150000.00',
        fecha: evento.fecha.toISOString(),
      });

      // A no debe recibir nada: la sala sale solo del token de B.
      expect(recibioA).toBe(false);

      socketA.close();
      socketB.close();
    });

    it('no emite cuando destino es null (retiro)', async () => {
      const socketA = await conectar(firmarToken(300));

      let recibio = false;
      socketA.on(EVENTO_SALDO_ACTUALIZADO, () => {
        recibio = true;
      });

      const evento: TransaccionCompletadaEvent = {
        referencia: 'PF-2026-000124',
        tipo: TipoTransaccion.RETIRO,
        monto: '250.00',
        fecha: new Date('2026-11-29T11:00:00.000Z'),
        ejecutadoPor: 300,
        origen: {
          userId: 300,
          nombre: 'Usuario A',
          email: 'usuario300@example.com',
          cuentaId: 3,
          saldoResultante: '750.00',
        },
        destino: null,
      };

      eventEmitter.emit(TRANSACCION_COMPLETADA, evento);

      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(recibio).toBe(false);

      socketA.close();
    });

    it('no lanza error si el destinatario no tiene sockets activos', async () => {
      const evento: TransaccionCompletadaEvent = {
        referencia: 'PF-2026-000125',
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: '10.00',
        fecha: new Date('2026-11-29T12:00:00.000Z'),
        ejecutadoPor: 400,
        origen: {
          userId: 400,
          nombre: 'Usuario Origen',
          email: 'usuario400@example.com',
          cuentaId: 4,
          saldoResultante: '90.00',
        },
        destino: {
          userId: 999999,
          nombre: 'Sin socket',
          email: 'sin-socket@example.com',
          cuentaId: 5,
          saldoResultante: '100.00',
        },
      };

      await expect(() =>
        eventEmitter.emit(TRANSACCION_COMPLETADA, evento),
      ).not.toThrow();
    });
  });
});
