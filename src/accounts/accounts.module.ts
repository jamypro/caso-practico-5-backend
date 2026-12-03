import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from './account.entity';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { CuentaNumeroGenerator } from './generators/cuenta-numero.generator';

@Module({
  imports: [TypeOrmModule.forFeature([Account])],
  controllers: [AccountsController],
  providers: [AccountsService, CuentaNumeroGenerator],
  exports: [AccountsService, TypeOrmModule],
})
export class AccountsModule {}
