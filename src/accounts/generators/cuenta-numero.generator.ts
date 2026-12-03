import { Injectable } from '@nestjs/common';

const MIN = 1_000_000_000;
const MAX = 9_999_999_999;

/**
 * Genera números de cuenta de 10 dígitos aleatorios (sin colisión por diseño:
 * la colisión contra el UNIQUE se resuelve con reintento en AccountsService).
 */
@Injectable()
export class CuentaNumeroGenerator {
  generar(): string {
    const numero = Math.floor(MIN + Math.random() * (MAX - MIN + 1));
    return numero.toString();
  }
}
