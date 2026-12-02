Proyecto: backend PayFlow con NestJS + TypeORM + MySQL 8. Idioma de código: nombres de dominio en español como en ROADMAP.md (nombre, saldo, monto, referencia), mensajes de error en español.
Reglas no negociables:
1. Depósitos, retiros y transferencias van dentro de una transacción MySQL (QueryRunner). Si algo falla, no queda nada.
2. Correos y WebSockets se disparan DESPUÉS del COMMIT mediante eventos internos (@nestjs/event-emitter). Un fallo de SMTP o Socket.io nunca revierte nada.
3. Solo correos de bienvenida y comprobantes. Sin OTP ni recuperación de contraseña.
4. Dinero: DECIMAL(15,2). Nunca float/double. Operar internamente en centavos enteros o con una librería decimal.
5. Operación rechazada = nada insertado en transactions y ningún correo.
6. TypeORM con synchronize: false; solo migraciones.
7. Nunca devolver el campo password en respuestas.
8. Todo endpoint documentado en Swagger (@ApiTags, @ApiBearerAuth, ejemplos en DTOs) y con al menos una prueba automatizada.
9. Leer ROADMAP.md antes de cualquier tarea. No inventar endpoints ni columnas que no estén ahí.
