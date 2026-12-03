import { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';
import { corsOrigins } from '../config/cors.config';

/**
 * Adaptador Socket.io que aplica EXACTAMENTE la misma lista de orígenes que la
 * API REST (RNF-02 / HU-06): lee `CORS_ORIGIN` y la separa por comas con la
 * misma utilidad `corsOrigins` que usa `main.ts`.
 */
export class SocketIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly configService: ConfigService,
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const serverOptions = {
      ...options,
      cors: {
        origin: corsOrigins(
          this.configService.getOrThrow<string>('CORS_ORIGIN'),
        ),
        methods: ['GET', 'POST'],
        credentials: true,
      },
    } as ServerOptions;

    return super.createIOServer(port, serverOptions);
  }
}
