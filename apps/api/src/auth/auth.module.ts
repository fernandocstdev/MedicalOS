import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import { ClerkSessionTokenVerifier, SessionTokenVerifier } from './clerk-token.verifier';
import { RateLimitGuard } from '../rate-limit/rate-limit.guard';
import { ReadOnlyGuard } from './read-only.guard';
import { RolesGuard } from './roles.guard';

@Module({
  providers: [
    { provide: SessionTokenVerifier, useClass: ClerkSessionTokenVerifier },
    // El orden importa: AuthGuard adjunta el contexto con el que RateLimitGuard cuenta por
    // usuario y que RolesGuard evalúa. Los límites van antes de los roles para que también
    // cuenten los intentos sin permiso.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useExisting: RateLimitGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Al final: a quien no tiene el rol se le responde 403, no que la prueba venció
    { provide: APP_GUARD, useClass: ReadOnlyGuard },
  ],
})
export class AuthModule {}
