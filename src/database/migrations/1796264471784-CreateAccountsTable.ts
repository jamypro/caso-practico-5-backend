import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAccountsTable1796264471784 implements MigrationInterface {
  name = 'CreateAccountsTable1796264471784';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`accounts\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`numero_cuenta\` varchar(20) NOT NULL,
        \`saldo\` decimal(15,2) NOT NULL DEFAULT '0.00',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_accounts_numero_cuenta\` (\`numero_cuenta\`),
        UNIQUE KEY \`UQ_accounts_user_id\` (\`user_id\`),
        CONSTRAINT \`CHK_accounts_saldo\` CHECK (\`saldo\` >= 0),
        CONSTRAINT \`FK_accounts_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `accounts`');
  }
}
