# PayFlow — Backend

API REST + WebSockets + correos transaccionales de una billetera digital.
Backend construido con **NestJS + TypeORM + MySQL 8**.

- **Alcance:** solo backend.
- **Idioma del dominio:** español (`nombre`, `saldo`, `monto`, `referencia`).
- **Documentación interactiva:** Swagger en `http://localhost:3000/api/docs`.

---

## 1. Stack

| Área | Herramienta |
|---|---|
| Framework | NestJS 12 (`@nestjs/core`, `@nestjs/common`, `@nestjs/config`) |
| Base de datos | MySQL 8, TypeORM (`synchronize: false`, solo migraciones) |
| Autenticación | JWT (`@nestjs/jwt`, `passport-jwt`) + `bcrypt` |
| Validación | `class-validator` + `class-transformer` |
| Documentación | `@nestjs/swagger` |
| Rate limiting | `@nestjs/throttler` |
| WebSockets | `@nestjs/websockets` + `socket.io` |
| Eventos internos | `@nestjs/event-emitter` |
| Correo | `nodemailer` (plantillas HTML con estilos en línea) |
| Pruebas | Jest + Supertest |

---

## 2. Requisitos previos

- **Node.js 20+** y **npm**.
- **Docker** (o un MySQL 8 accesible por red).

---

## 3. Instalación en 10 minutos

```bash
# 1. Clonar y entrar al proyecto
git clone https://github.com/jamypro/caso-practico-5-backend.git
cd caso-practico-5-backend

# 2. Crear el archivo de entorno a partir del ejemplo
cp .env.example .env          # Windows: copy .env.example .env

# 3. Levantar MySQL 8 con Docker
docker compose up -d

# 4. Instalar dependencias
npm install

# 5. Aplicar migraciones (crea users, accounts y transactions)
npm run migration:run

# 6. Crear el usuario ADMIN inicial (para depósitos y rutas de ADMIN)
npm run seed

# 7. Arrancar la API en modo desarrollo
npm run start:dev
```

8. Abre **Swagger** en <http://localhost:3000/api/docs> y prueba los endpoints.

> **Admin inicial:** `npm run seed` crea un ADMIN idempotente con
> `admin@payflow.com` / `admin123` (salvo que lo cambies en `.env`). Con ese
> login obtienes un JWT con `rol: ADMIN` para el depósito y las rutas de ADMIN.

> **Nota:** las variables `SMTP_*` pueden quedar con los valores de ejemplo del
> `.env.example` para desarrollo local. La app arranca igual; si el envío de
> correo falla, el error queda en los logs y **nunca** revierte una operación.

---

## 4. Variables de entorno (`.env`)

Ningún `.env` real se sube al repositorio; solo `.env.example`. El esquema se
valida al arrancar (`src/config/env.validation.ts`): si falta una variable, la
app falla con un error claro.

| Variable | Descripción | Ejemplo |
|---|---|---|
| `PORT` | Puerto HTTP de la API | `3000` |
| `DB_HOST` | Host de MySQL | `localhost` |
| `DB_PORT` | Puerto de MySQL | `3306` |
| `DB_USER` | Usuario de MySQL | `payflow` |
| `DB_PASSWORD` | Contraseña de MySQL | `change_me` |
| `DB_NAME` | Base de datos | `payflow` |
| `JWT_SECRET` | Secreto para firmar JWT | `change_me_long_random_string` |
| `JWT_EXPIRES_IN` | Vida del token | `1h` |
| `CORS_ORIGIN` | Orígenes permitidos, separados por coma | `http://localhost:5173,...` |
| `THROTTLE_TTL` | Ventana del rate limiting (ms) | `60000` |
| `THROTTLE_LIMIT` | Límite global de peticiones por ventana | `60` |
| `TRUST_PROXY` | *(opcional)* confianza en `X-Forwarded-For` (`true`, `false`, `1`, `2`, subredes) | *(vacío)* |
| `SMTP_HOST` | Host SMTP | `smtp.example.com` |
| `SMTP_PORT` | Puerto SMTP | `587` |
| `SMTP_USER` | Usuario SMTP | `usuario` |
| `SMTP_PASS` | Contraseña SMTP | `clave` |
| `MAIL_FROM` | Remitente de los correos | `"PayFlow <no-reply@payflow.example>"` |
| `ADMIN_NOMBRE` | *(opcional)* Nombre del ADMIN inicial del seed | `Administrador` |
| `ADMIN_EMAIL` | *(opcional)* Email del ADMIN inicial del seed | `admin@payflow.com` |
| `ADMIN_PASSWORD` | *(opcional)* Contraseña del ADMIN inicial del seed | `admin123` |

---

## 5. Scripts

| Script | Descripción |
|---|---|
| `npm run start` | Compila y arranca |
| `npm run start:dev` | Arranca en modo watch (desarrollo) |
| `npm run start:debug` | Arranca con debugger |
| `npm run start:prod` | Ejecuta el build de producción (`dist/main`) |
| `npm run build` | Compila con `nest build` |
| `npm run lint` | ESLint sobre `src` y `test` |
| `npm run format` | Prettier sobre `src` y `test` |
| `npm run migration:generate` | Genera una migración nueva (`-- <nombre>`) |
| `npm run migration:run` | Aplica migraciones pendientes |
| `npm run migration:revert` | Revierte la última migración |
| `npm run seed` | Crea el usuario ADMIN inicial (idempotente) |
| `npm run test` | Tests unitarios |
| `npm run test:e2e` | Tests end-to-end |
| `npm run test:cov` | Tests con cobertura |
| `npm run test:watch` | Tests en modo watch |

---

## 6. Endpoints

Todos los endpoints están documentados en Swagger con `@ApiTags` y, cuando
aplican, `@ApiBearerAuth`.

| Módulo | Método y ruta | Acceso | Rate limit | Notas |
|---|---|---|---|---|
| Auth | `POST /auth/register` | Público | — | Crea usuario (rol USUARIO) y su cuenta en la misma transacción |
| Auth | `POST /auth/login` | Público | 5/min | Devuelve JWT `{ sub, email, rol }` |
| Users | `GET /users/me` | Autenticado | — | Perfil propio |
| Users | `GET /users` | ADMIN | — | Listado general |
| Users | `PATCH /users/:id/rol` | ADMIN | — | Asignar `ADMIN` / `USUARIO` |
| Accounts | `GET /accounts/me` | Autenticado | — | Saldo y número de cuenta propios |
| Accounts | `GET /accounts` | ADMIN | — | Listado administrativo |
| Transactions | `POST /transactions/deposito` | ADMIN | 10/min | Depósito a una cuenta por `numeroCuenta` |
| Transactions | `POST /transactions/retiro` | USUARIO | 10/min | Retiro de la cuenta propia |
| Transactions | `POST /transactions/transferencia` | Autenticado | 10/min | Transferencia entre cuentas |
| Transactions | `GET /transactions/historial` | Autenticado | — | Historial paginado (`?page=&limit=`), solo movimientos propios |
| Transactions | `GET /transactions/:referencia` | Autenticado | — | Comprobante (solo participantes o ADMIN) |

**Códigos de error:** `400` (validación, fondos insuficientes, monto ≤ 0,
auto-transferencia), `401` (token ausente/inválido), `403` (rol insuficiente),
`404` (cuenta/usuario/comprobante inexistente), `409` (email duplicado),
`429` (límite excedido).

---

## 7. WebSockets (tiempo real)

- **Handshake:** el cliente envía el JWT en `socket.handshake.auth.token`.
  El gateway lo verifica con `JwtService`.
- **Salas privadas:** cada usuario se une a `user_{userId}`. La sala sale
  **solo** del `sub` del token: ningún cliente puede unirse a salas ajenas.
- **CORS:** el gateway aplica la misma lista de `CORS_ORIGIN` que la API REST.

| Evento | Dirección | Cuándo se emite |
|---|---|---|
| `saldo_actualizado` | Servidor → sala `user_{destino}` | Tras el COMMIT de un **depósito** o **transferencia**, solo al titular de la cuenta destino |
| `error_autorizacion` | Servidor → socket | Handshake con token ausente, inválido o expirado (antes de desconectar) |

Payload de `saldo_actualizado`:

```json
{
  "tipo": "TRANSFERENCIA",
  "monto": "50000.00",
  "referencia": "PF-2026-482913",
  "nuevoSaldo": "150000.00",
  "fecha": "2026-12-02T10:00:00.000Z"
}
```

> Los montos viajan como `string` para no perder precisión (nunca `float`).

---

## 8. Decisiones de diseño

### Formato de referencia
`PF-<año actual>-<6 dígitos aleatorios>` (ej. `PF-2026-482913`).
- Se usa el **año actual** (no un `2026` fijo) para que no quede desfasado.
- Los 6 dígitos son aleatorios. Ante colisión con el `UNIQUE`, se reintenta
  (máximo 10 intentos); el `UNIQUE` sobre `referencia` es la última defensa.

### Número de cuenta
10 dígitos aleatorios en el rango `1.000.000.000`–`9.999.999.999` (ej. `3182947561`).
La colisión contra el `UNIQUE` se resuelve con reintento (máximo 5 intentos).

### Comprobante por correo (emisor y receptor)
Decisión del equipo: en una **transferencia** se envía comprobante **al emisor y
al receptor**, cada uno con su saldo resultante. En **depósito** va al titular de
la cuenta destino; en **retiro** va al titular de la cuenta origen.

### Eventos que emiten sockets
Solo se notifica en tiempo real **al destinatario** de una operación con cuenta
destino (depósito y transferencia), en su sala privada `user_{userId}`. El retiro
no emite socket (el usuario recibe su saldo en la respuesta HTTP). Ningún evento
se envía a terceros.

---

## 9. Reglas no negociables (resumen)

1. Depósitos, retiros y transferencias corren dentro de una transacción MySQL
   (`QueryRunner` con `SELECT ... FOR UPDATE` y orden de bloqueo por `id`).
2. Correos y WebSockets se disparan **después del COMMIT** vía
   `@nestjs/event-emitter`; un fallo de SMTP/Socket.io no revierte nada.
3. Solo correos de bienvenida y comprobantes (sin OTP ni recuperación).
4. Dinero en `DECIMAL(15,2)`, operado internamente en centavos enteros.
5. Operación rechazada = nada en `transactions` y ningún correo.
6. `synchronize: false`; solo migraciones.
7. El campo `password` nunca se devuelve en respuestas.
8. Todo endpoint documentado en Swagger y con al menos una prueba automatizada.

---

## 10. Pruebas

```bash
npm run test      # unitarias
npm run test:e2e  # end-to-end (registro → login → depósito → transferencia → comprobante)
```

Cobertura destacada: fondos insuficientes, monto negativo, auto-transferencia,
atomicidad (rollback), concurrencia (sin saldo negativo), rate limiting (429),
CORS, handshake de WebSockets y envío de correos (bienvenida y comprobante).

---

## 11. Estructura

```
src/
├── main.ts                  # CORS, ValidationPipe global, Swagger, adaptador Socket.io
├── app.module.ts            # Throttler, TypeORM, módulos, guard global
├── config/                  # Validación de entorno, CORS, trust proxy
├── common/                  # decorators, guards, enums, eventos, utils
├── auth/                    # registro, login (RF-01 handshake se apoya en su JWT)
├── users/                   # perfil, listado, asignación de roles
├── accounts/                # billetera, saldo, listado admin
├── transactions/            # depósito, retiro, transferencia, historial
├── websockets/              # gateway Socket.io, salas user_{userId}
├── notifications/           # Nodemailer, plantillas HTML, listeners
│   └── templates/
└── database/
    └── migrations/
```

---

## 12. Equipo

Jaider Ronaldo Martinez Obando · Andrea Ortiz Mayoral · Jeison Andres Males ·
Jefferson Andres Claros Muñoz — Docente: Samir Alegría.
