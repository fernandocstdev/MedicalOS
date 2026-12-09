import { Global, Module } from '@nestjs/common';
import { ClerkBackendOrganizations, ClerkOrganizations } from './clerk-organizations';

/** Acceso a la API de Clerk (organizaciones e invitaciones), disponible en toda la app. */
@Global()
@Module({
  providers: [{ provide: ClerkOrganizations, useClass: ClerkBackendOrganizations }],
  exports:   [ClerkOrganizations],
})
export class ClerkModule {}
