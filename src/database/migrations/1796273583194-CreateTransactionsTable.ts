import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTransactionsTable1796273583194 implements MigrationInterface {
  name = 'CreateTransactionsTable1796273583194';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`transactions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`referencia\` varchar(20) NOT NULL,
        \`tipo\` enum('DEPOSITO', 'RETIRO', 'TRANSFERENCIA') NOT NULL,
        \`monto\` decimal(15,2) NOT NULL,
        \`cuenta_origen_id\` int NULL,
        \`cuenta_destino_id\` int NULL,
        \`saldo_origen_resultante\` decimal(15,2) NULL,
        \`saldo_destino_resultante\` decimal(15,2) NULL,
        \`ejecutado_por\` int NOT NULL,
        \`fecha\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_transactions_referencia\` (\`referencia\`),
        CONSTRAINT \`CHK_transactions_monto\` CHECK (\`monto\` > 0),
        CONSTRAINT \`FK_transactions_cuenta_origen\` FOREIGN KEY (\`cuenta_origen_id\`) REFERENCES \`accounts\`(\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_transactions_cuenta_destino\` FOREIGN KEY (\`cuenta_destino_id\`) REFERENCES \`accounts\`(\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_transactions_ejecutado_por\` FOREIGN KEY (\`ejecutado_por\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `transactions`');
  }
}
