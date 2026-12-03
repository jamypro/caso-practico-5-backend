import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

/**
 * Envío de correos transaccionales (RF-03 y RF-04) con Nodemailer.
 *
 * - El transporte se configura con las variables SMTP_* y MAIL_FROM del .env
 *   (leídas del ConfigService global).
 * - El envío va SIEMPRE en try/catch: un fallo de SMTP se registra con Logger
 *   y no se relanza (regla 2 de AGENTS.md), para no revertir operaciones.
 * - `setImmediate` difiere el envío para no bloquear la respuesta HTTP.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly remitente: string;

  constructor(configService: ConfigService) {
    const smtpPort = configService.getOrThrow<number>('SMTP_PORT');

    this.transporter = nodemailer.createTransport({
      host: configService.getOrThrow<string>('SMTP_HOST'),
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: configService.getOrThrow<string>('SMTP_USER'),
        pass: configService.getOrThrow<string>('SMTP_PASS'),
      },
    });

    this.remitente = configService.getOrThrow<string>('MAIL_FROM');
  }

  /**
   * Programa el envío de un correo HTML sin bloquear a quien lo llama.
   * Nunca lanza: cualquier error queda registrado y no se propaga.
   */
  enviar(para: string, asunto: string, html: string): void {
    setImmediate(() => {
      void this.enviarDeFormaSegura(para, asunto, html);
    });
  }

  private async enviarDeFormaSegura(
    para: string,
    asunto: string,
    html: string,
  ): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.remitente,
        to: para,
        subject: asunto,
        html,
      });
      this.logger.log(`Correo enviado a ${para} (asunto: ${asunto})`);
    } catch (error) {
      this.logger.error(
        `Error al enviar correo a ${para} (no afecta la operación)`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
