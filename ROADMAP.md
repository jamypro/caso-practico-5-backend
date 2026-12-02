# Roadmap: Backend PayFlow (NestJS + MySQL)

**Equipo:** Jaider Ronaldo Martinez Obando, Andrea Ortiz Mayoral, Jeison Andres Males, Jefferson Andres Claros Muñoz
**Repositorio:** https://github.com/jamypro/caso-practico-5-backend.git
**Docente:** Samir Alegría
**Alcance:** solo backend (API REST + WebSockets + correos transaccionales)

> **Regla del docente:** las ramas y los Pull Requests de los RF quedan pendientes de aprobación. Se puede programar en local desde la Fase 0, pero los PR no se abren hasta recibir el visto bueno del docente.

---

## 1. Reglas de arquitectura que no se negocian

1. **Atomicidad:** depósitos, retiros y transferencias se ejecutan dentro de una transacción de MySQL. Si algo falla, no queda ningún movimiento ni cambio de saldo.
2. **Desacoplamiento:** correos y WebSockets se disparan **después del COMMIT**, nunca dentro de la transacción. Un fallo de SMTP o de Socket.io no revierte nada.
3. **Correo restringido:** solo se envían correos de procesos operativos (bienvenida y comprobantes). No se implementan OTP ni recuperación de contraseña.
4. **Dinero en decimales exactos:** columnas `DECIMAL(15,2)`. Nunca `FLOAT` ni `DOUBLE`.
5. **Rechazo sin rastro:** si una operación se rechaza (fondos insuficientes, monto ≤ 0, DTO inválido), no se inserta nada en `transactions` y no se envía correo.

---

## 2. Stack y dependencias

| Área | Paquete / herramienta |
|---|---|
| Framework | `@nestjs/core`, `@nestjs/common`, `@nestjs/config` |
| Base de datos | MySQL 8, `@nestjs/typeorm`, `typeorm`, `mysql2` |
| Autenticación | `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt` |
| Validación | `class-validator`, `class-transformer` |
| Documentación | `@nestjs/swagger` |
| Rate limiting (RNF-01) | `@nestjs/throttler` |
| WebSockets (RF-01, RF-02) | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` |
| Eventos internos | `@nestjs/event-emitter` |
| Correo (RF-03, RF-04) | `nodemailer` |
| Pruebas | `jest`, `supertest`, `@nestjs/testing` |
| Entorno local | Docker Compose con MySQL 8 |

---

## 3. Estructura de carpetas

```
src/
├── main.ts                    # CORS (RNF-02), ValidationPipe global, Swagger
├── app.module.ts              # ThrottlerModule global (RNF-01), TypeORM, módulos
├── config/                    # Validación de variables de entorno
├── common/
│   ├── decorators/            # @Roles(), @CurrentUser()
│   ├── guards/                # AuthGuard (JWT), RolesGuard
│   ├── enums/                 # Rol (ADMIN, USUARIO), TipoTransaccion
│   └── utils/                 # generador de referencia PF-2026-XXXXXX
├── auth/                      # RF-01 (handshake), registro, login
├── users/                     # perfil, listado, asignación de roles
├── accounts/                  # billetera, saldo, listado admin
├── transactions/              # depósito, retiro, transferencia, historial
├── websockets/                # Gateway Socket.io, salas user_{userId}
├── notifications/             # Nodemailer, plantillas HTML, listeners
│   └── templates/
└── database/
    └── migrations/
test/                          # e2e
```

---

## 4. Modelo de datos (MySQL)

**`users`**
- `id` (PK, INT autoincremental)
- `nombre` VARCHAR(100)
- `email` VARCHAR(150), UNIQUE
- `password` VARCHAR(255) (hash bcrypt, nunca se devuelve en respuestas)
- `rol` ENUM('ADMIN','USUARIO'), default `USUARIO`
- `created_at`, `updated_at`

**`accounts`**
- `id` (PK)
- `user_id` (FK → users.id), UNIQUE, relación 1:1
- `numero_cuenta` VARCHAR(20), UNIQUE
- `saldo` DECIMAL(15,2), default 0, CHECK `saldo >= 0`
- `created_at`, `updated_at`

**`transactions`**
- `id` (PK)
- `referencia` VARCHAR(20), UNIQUE (formato `PF-2026-XXXXXX`)
- `tipo` ENUM('DEPOSITO','RETIRO','TRANSFERENCIA')
- `monto` DECIMAL(15,2), CHECK `monto > 0`
- `cuenta_origen_id` (FK → accounts.id, NULL en depósitos)
- `cuenta_destino_id` (FK → accounts.id, NULL en retiros)
- `saldo_origen_resultante`, `saldo_destino_resultante` DECIMAL(15,2), NULL cuando no aplican
- `ejecutado_por` (FK → users.id, el ADMIN en depósitos)
- `fecha` DATETIME, default CURRENT_TIMESTAMP

**Decisiones a acordar en el equipo y documentar en el README:**
- Formato exacto de `XXXXXX` (recomendado: 6 dígitos aleatorios, con reintento si colisiona contra el UNIQUE).
- Año de la referencia: fijo `2026` o año actual. Recomendado: año actual, para que no quede desfasado.
- Número de cuenta: formato y generación (recomendado: 10 dígitos aleatorios sin colisión).

---

## 5. Endpoints previstos

| Módulo | Método y ruta | Acceso | Notas |
|---|---|---|---|
| Auth | `POST /auth/register` | Público | Rol USUARIO, crea cuenta en la misma transacción |
| Auth | `POST /auth/login` | Público | Throttle 5/min. Devuelve JWT |
| Users | `GET /users/me` | Autenticado | Perfil propio |
| Users | `GET /users` | ADMIN | Listado general |
| Users | `PATCH /users/:id/rol` | ADMIN | Asignación ADMIN / USUARIO |
| Accounts | `GET /accounts/me` | Autenticado | Saldo e información de cuenta |
| Accounts | `GET /accounts` | ADMIN | Listado administrativo |
| Transactions | `POST /transactions/deposito` | ADMIN | Throttle 10/min |
| Transactions | `POST /transactions/retiro` | USUARIO | Throttle 10/min |
| Transactions | `POST /transactions/transferencia` | Autenticado | Throttle 10/min |
| Transactions | `GET /transactions/historial` | Autenticado | Paginado, solo movimientos propios |
| Transactions | `GET /transactions/:referencia` | Autenticado | Detalle de comprobante (solo si participa) |

Códigos de error esperados: `400` (validación o fondos insuficientes), `401` (sin token o token inválido), `403` (rol insuficiente), `404` (cuenta o usuario inexistente), `409` (email duplicado), `429` (límite excedido).

---

## 6. Fases de desarrollo

Duración orientativa: **5 semanas**. Las fases 3 y 4 pueden correr en paralelo con la 2 si el equipo se divide bien.

### Fase 0: Preparación (Semana 1)

**Objetivo:** que cualquier integrante pueda clonar, levantar y correr el proyecto en 10 minutos.

- [ ] Crear proyecto NestJS con `nest new`, configurar ESLint y Prettier.
- [ ] Crear `docker-compose.yml` con MySQL 8 y un `.env.example` con todas las variables (sección 9).
- [ ] Configurar `ConfigModule` con validación de variables de entorno.
- [ ] Configurar TypeORM con migraciones (`synchronize: false`).
- [ ] Activar `ValidationPipe` global con `whitelist: true` y `forbidNonWhitelisted: true`.
- [ ] Configurar Swagger en `/api/docs`.
- [ ] Crear ramas `develop` y `main`. Ramas de trabajo según sección 7.
- [ ] Definir enums compartidos (`Rol`, `TipoTransaccion`) en `common/enums`.
- [ ] Redactar el README con pasos de instalación y convenciones.

**Criterio de salida:** `npm run start:dev` levanta, conecta a MySQL y muestra Swagger.

---

### Fase 1: Núcleo — Auth, Users, Accounts (Semana 2)

**Objetivo:** registro, login, roles y billetera automática.

**Auth**
- [ ] Entidad `User` y migración.
- [ ] `POST /auth/register`: valida DTO, verifica email único, hashea con bcrypt (10 rondas), asigna rol USUARIO.
- [ ] El registro crea la cuenta con saldo 0 **dentro de la misma transacción de BD**. Si falla la cuenta, se revierte el usuario.
- [ ] Emitir evento interno `usuario.registrado` **después del commit** (lo consume la Fase 5).
- [ ] `POST /auth/login`: valida credenciales con `bcrypt.compare` y devuelve JWT con payload `{ sub, email, rol }`.
- [ ] Implementar `AuthGuard` (JWT) y `RolesGuard`, y el decorador `@Roles()`.

**Users**
- [ ] `GET /users/me`, `GET /users` (ADMIN), `PATCH /users/:id/rol` (ADMIN).
- [ ] Regla: un ADMIN no puede quitarse a sí mismo el rol si es el único ADMIN.
- [ ] Nunca exponer el campo `password` en ninguna respuesta (usar `@Exclude()` o DTOs de salida).

**Accounts**
- [ ] Entidad `Account` con relación 1:1 con `User`.
- [ ] `GET /accounts/me` y `GET /accounts` (ADMIN).

**Criterio de salida:** registro → login → `GET /users/me` funciona con token. Un USUARIO recibe 403 al llamar una ruta de ADMIN.

---

### Fase 2: Transacciones atómicas (Semanas 3 y 4)

**Objetivo:** depósitos, retiros y transferencias con consistencia garantizada.

- [ ] Generador de referencia `PF-2026-XXXXXX` con reintento ante colisión.
- [ ] Usar `QueryRunner` de TypeORM: `startTransaction`, `commitTransaction` y `rollbackTransaction` en `finally` con `release`.
- [ ] Bloquear filas con `SELECT ... FOR UPDATE` (`lock: { mode: 'pessimistic_write' }`).
- [ ] **Bloquear siempre las cuentas en el mismo orden (por `id` ascendente)** para evitar deadlocks en transferencias cruzadas.
- [ ] Validaciones de negocio:
  - Monto mayor que 0.
  - Saldo suficiente en retiros y transferencias.
  - Cuenta destino existente.
  - No transferir a la propia cuenta.
- [ ] **Depósito (ADMIN):** suma al saldo destino, registra el ADMIN que lo ejecuta.
- [ ] **Retiro (USUARIO):** resta del saldo propio.
- [ ] **Transferencia:** resta al origen y suma al destino en la misma transacción.
- [ ] Al hacer COMMIT, emitir evento interno `transaccion.completada` con tipo, monto, referencia, saldos resultantes, fecha y ids de participantes. Este evento alimenta las Fases 4 y 5.
- [ ] `GET /transactions/historial` con paginación (`?page=&limit=`) y orden por fecha descendente.
- [ ] `GET /transactions/:referencia` con control de acceso (solo participantes o ADMIN).

**Criterio de salida:** un depósito de $50.000 COP aumenta el saldo exactamente en esa cifra. Una transferencia por encima del saldo devuelve 400 y no deja filas nuevas en `transactions`.

---

### Fase 3: Seguridad perimetral — RNF-01 y RNF-02 (Semana 3, en paralelo)

**RNF-01 Rate limiting (HU-05)**
- [ ] `ThrottlerModule.forRoot` global con 60 peticiones por minuto por IP.
- [ ] `@Throttle({ default: { limit: 5, ttl: 60000 } })` en `POST /auth/login`.
- [ ] `@Throttle({ default: { limit: 10, ttl: 60000 } })` en `retiro` y `transferencia`.
- [ ] Si la API corre detrás de proxy o Nginx, configurar `trust proxy` para que la IP real sea la que se cuenta.
- [ ] Verificar la respuesta `429 Too Many Requests` en los tres niveles.

**RNF-02 CORS (HU-06)**
- [ ] Leer `CORS_ORIGIN` del `.env` y separarlo por comas.
- [ ] `app.enableCors({ origin: orígenes, methods: ['GET','POST','PATCH','DELETE'], allowedHeaders: ['Authorization','Content-Type'] })`.
- [ ] Revisar que el preflight `OPTIONS` solo devuelva esos métodos y cabeceras.
- [ ] Aplicar la misma lista de orígenes al Gateway de WebSockets (Fase 4).

**Criterio de salida:** un origen no listado recibe bloqueo del navegador. Un origen listado recibe `Access-Control-Allow-Origin` coincidente.

---

### Fase 4: WebSockets en tiempo real — RF-01 y RF-02 (Semana 4)

**Objetivo:** notificar al destinatario sin exponer eventos a terceros.

**RF-01: Autenticación y salas privadas (HU-01)**
- [ ] `@WebSocketGateway` con Socket.io y CORS heredado de la sección anterior.
- [ ] Middleware de handshake: leer el token de `socket.handshake.auth.token`, verificarlo con `JwtService`.
- [ ] Si falta el token, es inválido o está expirado: emitir error de autorización y `disconnect()` sin unir a ninguna sala.
- [ ] Si es válido: extraer `sub` y `socket.join(\`user_${sub}\`)`.
- [ ] Ningún socket puede unirse a salas de otros usuarios (la sala sale solo del token).

**RF-02: Actualización de saldo en tiempo real (HU-02)**
- [ ] Escuchar `transaccion.completada` con `@OnEvent`.
- [ ] Emitir `saldo_actualizado` **solo** a `user_{destinatarioId}` con el payload:
  ```json
  { "tipo": "TRANSFERENCIA", "monto": 50000, "referencia": "PF-2026-XXXXXX", "nuevoSaldo": 150000, "fecha": "2026-11-29T10:00:00Z" }
  ```
- [ ] Si el destinatario no tiene sockets activos, no pasa nada: la transacción ya está confirmada.
- [ ] Cubrir con prueba que el payload tiene exactamente las propiedades esperadas.

**Criterio de salida:** con dos clientes conectados (user_A y user_B), una transferencia de A a B solo llega a B. Un socket sin token válido queda desconectado.

---

### Fase 5: Correos transaccionales — RF-03 y RF-04 (Semana 4, en paralelo)

**Objetivo:** correos HTML sin afectar nunca a la base de datos.

**Configuración**
- [ ] Transporte de Nodemailer con variables SMTP del `.env`.
- [ ] Plantillas HTML en `notifications/templates/` como funciones que reciben datos y devuelven string, con estilos en línea.

**RF-03: Bienvenida (HU-03)**
- [ ] Listener de `usuario.registrado` (creado en Fase 1).
- [ ] Correo con nombre del titular, identificador de cuenta, estado activo, recomendaciones básicas y remitente `MAIL_FROM`.

**RF-04: Comprobante (HU-04)**
- [ ] Listener de `transaccion.completada`.
- [ ] Correo con referencia `PF-2026-XXXXXX`, tipo, monto, fecha/hora exacta y saldo actualizado.
- [ ] Depósito y retiro: se envía al titular de la cuenta afectada.
- [ ] Transferencia: el equipo decide si envía a emisor y receptor (recomendado: ambos). Documentar la decisión en el README.

**Reglas de robustez**
- [ ] Envolver el envío en `try/catch`. Registrar el error con `Logger` y **no relanzarlo**.
- [ ] Usar `setImmediate` o similar para que el envío no bloquee la respuesta HTTP.
- [ ] Verificar que una operación rechazada no genera correo (HU-04, escenario 2).

**Criterio de salida:** con el SMTP apagado, el registro y las transacciones siguen funcionando y el error queda en los logs. Con el SMTP encendido, llega el correo con la misma referencia que está en la BD.

---

### Fase 6: Calidad, documentación y entrega (Semana 5)

**Pruebas**
- [ ] Unit tests de servicios de transacciones (casos de fondos insuficientes, monto negativo y auto-transferencia).
- [ ] E2E del flujo completo: registro → login → depósito (ADMIN) → transferencia → historial → comprobante.
- [ ] **Prueba de concurrencia:** dos transferencias simultáneas desde la misma cuenta no deben dejar saldo negativo.
- [ ] Prueba de rate limiting: 6 logins seguidos devuelven 429 en el sexto.
- [ ] Prueba de atomicidad: forzar un error después de restar el saldo y verificar rollback.

**Documentación**
- [ ] Swagger con `@ApiTags`, `@ApiBearerAuth` y ejemplos en DTOs.
- [ ] README final: instalación, variables, scripts, endpoints y decisiones de diseño.
- [ ] Seed de un usuario ADMIN inicial (por script o migración).

**Cierre**
- [ ] Revisar cada HU contra su criterio de aceptación (sección 8).
- [ ] Demo en vivo: registro, login, depósito, transferencia con socket abierto, correo recibido y 429 en el login.
- [ ] Abrir PR de cada rama hacia `develop` **después de la aprobación docente**.

---

## 7. Flujo de trabajo en Git

**Ramas**

| Rama | Contenido | Responsable |
|---|---|---|
| `main` | Versión entregable. Protegida, solo recibe merges desde `develop` | Equipo |
| `develop` | Integración. Base de todas las ramas de trabajo | Equipo |
| `feature/core-auth-users` | Auth, Users (Fase 1) | Jaider (Auth) y Jefferson (Users) |
| `feature/accounts` | Accounts (Fase 1) | Andrea |
| `feature/transactions` | Transacciones (Fase 2) | Jeison, con revisión de Jaider |
| `feature/rate-limiting` | RNF-01 | Jeison |
| `feature/cors-security` | RNF-02 | Jefferson |
| `feature/websockets-realtime` | RF-01 y RF-02 | Jaider |
| `feature/nodemailer-notifications` | RF-03 y RF-04 | Andrea |

**Reglas**
- Commits convencionales: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`.
- Ningún PR se mergea sin al menos una revisión de otro integrante.
- Los archivos centrales (`main.ts`, `app.module.ts`, `.env.example`) se modifican en ventanas coordinadas para evitar conflictos. Avisar en el grupo antes de tocarlos.
- Hacer `git pull --rebase` de `develop` al menos una vez por día.

---

## 8. Matriz de responsabilidades

| Integrante | Responsabilidad asignada en el documento | Apoyo en el núcleo |
|---|---|---|
| **Jaider Ronaldo Martinez Obando** | RF-01, RF-02 (WebSockets) | Auth con JWT (el handshake depende de él) y revisión de Transacciones |
| **Andrea Ortiz Mayoral** | RF-03, RF-04 (Nodemailer) | Accounts y plantillas HTML |
| **Jeison Andres Males** | RNF-01 (Rate Limiting) | Transacciones (líder del módulo, por ser el más crítico) |
| **Jefferson Andres Claros Muñoz** | RNF-02 (CORS) | Users, Swagger y documentación del README |

**Pruebas de aceptación por HU**

| HU | Escenarios a automatizar | Responsable |
|---|---|---|
| HU-01 | Conexión válida, sin token o expirado, aislamiento user_A vs user_B | Jaider |
| HU-02 | Evento tras COMMIT, desconectado sin error, payload correcto | Jaider |
| HU-03 | Registro con correo, registro con SMTP caído, estructura HTML | Andrea |
| HU-04 | Comprobante tras operación, sin correo si se rechaza, coincidencia de referencia | Andrea |
| HU-05 | Tráfico normal, 429 en login, 429 en transacciones | Jeison |
| HU-06 | Origen permitido, origen bloqueado, métodos y cabeceras en preflight | Jefferson |

---

## 9. Variables de entorno (`.env.example`)

```env
# Servidor
PORT=3000

# Base de datos MySQL
DB_HOST=localhost
DB_PORT=3306
DB_USER=payflow
DB_PASSWORD=change_me
DB_NAME=payflow

# JWT
JWT_SECRET=change_me_long_random_string
JWT_EXPIRES_IN=1h

# CORS (RNF-02): orígenes separados por coma
CORS_ORIGIN=http://localhost:5173,https://app.payflow.example

# Rate limiting (RNF-01)
THROTTLE_TTL=60000
THROTTLE_LIMIT=60

# Correo (RF-03, RF-04)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=usuario
SMTP_PASS=clave
MAIL_FROM="PayFlow <no-reply@payflow.example>"
```

Ningún `.env` real se sube al repositorio. Solo se sube `.env.example`.

---

## 10. Definition of Done

Una tarea solo se considera terminada cuando:

1. Cumple su criterio de aceptación de la HU asociada.
2. Tiene al menos una prueba automatizada que la valide.
3. Aparece documentada en Swagger.
4. Pasa lint y tests en local.
5. Fue revisada por otro integrante en un PR aprobado.
6. No introduce secretos en el código ni en el historial.

---

## 11. Riesgos y mitigación

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Saldos inconsistentes por concurrencia | Alto | Bloqueo pesimista, orden fijo de bloqueo, prueba de concurrencia |
| Deadlocks en transferencias cruzadas | Medio | Bloquear siempre por `id` ascendente |
| Correo o SMTP caído bloquea el registro | Alto | Envío después del COMMIT con `try/catch` |
| Socket emite a sala equivocada | Alto | La sala sale solo del `sub` del JWT validado |
| Conflictos en `main.ts` y `app.module.ts` | Medio | Ventanas de cambio coordinadas |
| Módulo de Transacciones sobrecargado en un solo integrante | Medio | Revisión cruzada de Jaider y pair programming en la Fase 2 |
| Falta de tiempo al cierre | Alto | Priorizar Fases 1 a 4 (núcleo y tiempo real). Fase 5 y pruebas extra como margen |

---

## 12. Checklist final de entrega

- [ ] Todas las ramas con PR aprobado por el docente
- [ ] Swagger accesible en `/api/docs`
- [ ] Migraciones ejecutan limpio desde una base vacía
- [ ] Demo de los 6 HU ejecutada sin errores
- [ ] README con instalación y decisiones de diseño
- [ ] Repositorio sin credenciales ni `.env` real
