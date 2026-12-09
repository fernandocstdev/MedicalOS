import { Module } from '@nestjs/common';
import { publicPrisma } from '@medicalos/db';
import { AccountController } from './account.controller';
import { AccountService, PUBLIC_PRISMA } from './account.service';

@Module({
  controllers: [AccountController],
  providers:   [AccountService, { provide: PUBLIC_PRISMA, useValue: publicPrisma }],
})
export class AccountModule {}
