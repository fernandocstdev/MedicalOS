import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import { ClerkSessionTokenVerifier, SessionTokenVerifier } from './clerk-token.verifier';
import { RolesGuard } from './roles.guard';

@Module({
  providers: [
    { provide: SessionTokenVerifier, useClass: ClerkSessionTokenVerifier },
    // El orden importa: AuthGuard adjunta el contexto que RolesGuard evalúa
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
