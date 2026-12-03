import { Module } from '@nestjs/common';
import { PayFlowGateway } from './payflow.gateway';
import { WebsocketsService } from './websockets.service';

/**
 * Módulo de WebSockets en tiempo real (RF-01 y RF-02).
 *
 * `JwtService` está disponible de forma global (JwtModule en AppModule) y el
 * listener de `transaccion.completada` usa `@nestjs/event-emitter` (también
 * global). No depende de TypeORM.
 */
@Module({
  providers: [PayFlowGateway, WebsocketsService],
  exports: [PayFlowGateway, WebsocketsService],
})
export class WebsocketsModule {}
