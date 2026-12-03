import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import * as bcrypt from 'bcrypt';
import { EntityManager } from 'typeorm';
import { Account } from '../accounts/account.entity';
import { CuentaNumeroGenerator } from '../accounts/generators/cuenta-numero.generator';
import { Rol } from '../common/enums/rol.enum';
import { User } from '../users/user.entity';
import dataSource from './data-source';

loadEnv();

const BCRYPT_ROUNDS = 10;
const MAX_INTENTOS_NUMERO_CUENTA = 5;

const VALORES_POR_DEFECTO = {
  nombre: 'Administrador',
  email: 'admin@payflow.com',
  password: 'admin123',
};

async function crearCuentaParaUsuario(
  manager: EntityManager,
  userId: number,
): Promise<Account> {
  const generator = new CuentaNumeroGenerator();
  const accountsRepo = manager.getRepository(Account);

  for (let intento = 0; intento < MAX_INTENTOS_NUMERO_CUENTA; intento += 1) {
    const numeroCuenta = generator.generar();
    const existente = await accountsRepo.findOne({
      where: { numeroCuenta },
    });

    if (existente) {
      continue;
    }

    return accountsRepo.save(
      accountsRepo.create({
        user: { id: userId },
        numeroCuenta,
        saldo: 0,
      }),
    );
  }

  throw new Error('No se pudo generar un número de cuenta único');
}

async function seed(): Promise<void> {
  await dataSource.initialize();

  const nombre =
    process.env.ADMIN_NOMBRE?.trim() || VALORES_POR_DEFECTO.nombre;
  const email = (
    process.env.ADMIN_EMAIL?.trim() || VALORES_POR_DEFECTO.email
  ).toLowerCase();
  const password = process.env.ADMIN_PASSWORD || VALORES_POR_DEFECTO.password;

  const usersRepo = dataSource.getRepository(User);
  const existente = await usersRepo.findOne({ where: { email } });

  if (existente) {
    console.log(
      `[seed] El usuario ADMIN ya existe: ${email} (rol ${existente.rol}). No se crea otro.`,
    );
    await dataSource.destroy();
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  await dataSource.transaction(async (manager) => {
    const usuarioGuardado = await manager.getRepository(User).save(
      manager.getRepository(User).create({
        nombre,
        email,
        password: passwordHash,
        rol: Rol.ADMIN,
      }),
    );

    await crearCuentaParaUsuario(manager, usuarioGuardado.id);
  });

  console.log(`[seed] Usuario ADMIN creado: ${email}`);
  await dataSource.destroy();
}

seed().catch(async (error: unknown) => {
  console.error('[seed] Error al crear el usuario ADMIN:', error);
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
  process.exit(1);
});
