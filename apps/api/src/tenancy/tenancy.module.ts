import { Global, Module } from '@nestjs/common';
import { TenantDirectoryService } from './tenant-directory.service';
import { TenantPrismaService } from './tenant-prisma.service';

@Global()
@Module({
  providers: [TenantDirectoryService, TenantPrismaService],
  exports:   [TenantDirectoryService, TenantPrismaService],
})
export class TenancyModule {}
