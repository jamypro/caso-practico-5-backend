import { Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { NotificationsService } from './notifications.service';

/**
 * Módulo de notificaciones por correo (RF-03 y RF-04).
 *
 * `ConfigService` es global (ConfigModule en AppModule), por lo que
 * MailService lee las variables SMTP_* y MAIL_FROM directamente.
 */
@Module({
  providers: [MailService, NotificationsService],
  exports: [MailService, NotificationsService],
})
export class NotificationsModule {}
