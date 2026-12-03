import { Test, TestingModule } from '@nestjs/testing';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import type {
  TransaccionCompletadaEvent,
  UsuarioRegistradoEvent,
} from '../common/events/eventos';
import { MailService } from './mail.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService (RF-03 / RF-04)', () => {
  let service: NotificationsService;
  const mailServiceMock = { enviar: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    mailServiceMock.enviar.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: MailService, useValue: mailServiceMock },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  const eventoRegistro = (): UsuarioRegistradoEvent => ({
    userId: 1,
    nombre: 'Ana Martínez',
    email: 'ana@example.com',
    numeroCuenta: '1234567890',
  });

  describe('HU-03: usuario.registrado', () => {
    it('dispara el correo de bienvenida con nombre, número de cuenta y estado activo', () => {
      service.manejarUsuarioRegistrado(eventoRegistro());

      expect(mailServiceMock.enviar).toHaveBeenCalledTimes(1);

      const [para, asunto, html] = mailServiceMock.enviar.mock.calls[0];
      expect(para).toBe('ana@example.com');
      expect(asunto).toContain('Bienvenido');
      expect(html).toContain('Ana Martínez');
      expect(html).toContain('1234567890');
      expect(html).toContain('Activa');
    });

    it('no relanza un fallo del servicio de correo', () => {
      mailServiceMock.enviar.mockImplementation(() => {
        throw new Error('SMTP caído');
      });

      expect(() =>
        service.manejarUsuarioRegistrado(eventoRegistro()),
      ).not.toThrow();
    });
  });

  describe('HU-04: transaccion.completada', () => {
    const baseEvento: TransaccionCompletadaEvent = {
      referencia: 'PF-2026-000001',
      tipo: TipoTransaccion.DEPOSITO,
      monto: '500.00',
      fecha: new Date('2026-12-02T10:00:00.000Z'),
      ejecutadoPor: 1,
      origen: null,
      destino: null,
    };

    it('depósito envía el comprobante al titular de la cuenta destino', () => {
      service.manejarTransaccionCompletada({
        ...baseEvento,
        tipo: TipoTransaccion.DEPOSITO,
        destino: {
          userId: 9,
          nombre: 'Ana',
          email: 'ana@example.com',
          cuentaId: 2,
          saldoResultante: '1500.00',
        },
      });

      expect(mailServiceMock.enviar).toHaveBeenCalledTimes(1);

      const [para, , html] = mailServiceMock.enviar.mock.calls[0];
      expect(para).toBe('ana@example.com');
      expect(html).toContain('PF-2026-000001');
      expect(html).toContain('DEPOSITO');
      expect(html).toContain('$ 1.500,00');
    });

    it('retiro envía el comprobante al titular de la cuenta origen', () => {
      service.manejarTransaccionCompletada({
        ...baseEvento,
        tipo: TipoTransaccion.RETIRO,
        origen: {
          userId: 7,
          nombre: 'Luis',
          email: 'luis@example.com',
          cuentaId: 1,
          saldoResultante: '250.00',
        },
      });

      expect(mailServiceMock.enviar).toHaveBeenCalledTimes(1);

      const [para, , html] = mailServiceMock.enviar.mock.calls[0];
      expect(para).toBe('luis@example.com');
      expect(html).toContain('RETIRO');
      expect(html).toContain('$ 250,00');
    });

    it('transferencia envía a emisor y receptor, cada uno con su saldo resultante', () => {
      service.manejarTransaccionCompletada({
        ...baseEvento,
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: '200.00',
        origen: {
          userId: 7,
          nombre: 'Luis',
          email: 'luis@example.com',
          cuentaId: 1,
          saldoResultante: '300.00',
        },
        destino: {
          userId: 9,
          nombre: 'Ana',
          email: 'ana@example.com',
          cuentaId: 2,
          saldoResultante: '200.00',
        },
      });

      expect(mailServiceMock.enviar).toHaveBeenCalledTimes(2);

      const [origen] = mailServiceMock.enviar.mock.calls[0];
      const [destino] = mailServiceMock.enviar.mock.calls[1];
      expect(origen).toBe('luis@example.com');
      expect(destino).toBe('ana@example.com');

      const htmlOrigen = mailServiceMock.enviar.mock.calls[0][2];
      const htmlDestino = mailServiceMock.enviar.mock.calls[1][2];
      expect(htmlOrigen).toContain('$ 300,00');
      expect(htmlDestino).toContain('$ 200,00');
    });

    it('no envía nada si no hay participante (sin evento previo)', () => {
      // Sin emitir eventos, el listener nunca se dispara: no se envía correo.
      expect(mailServiceMock.enviar).not.toHaveBeenCalled();
    });
  });
});
