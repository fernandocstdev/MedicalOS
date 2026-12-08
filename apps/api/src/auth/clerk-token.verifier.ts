import { Inject, Injectable, Logger } from '@nestjs/common';
import { verifyToken } from '@clerk/backend';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

type VerifiedPayload = { sub: string; azp?: string; v?: number; o?: { id?: string }; org_id?: string };

export interface VerifiedSession {
  clerkUserId: string;
  /** Organización activa en la sesión (null si el usuario no tiene una activa) */
  orgId:       string | null;
  /**
   * Claim `azp`: origen donde se emitió el token (null si no viene). No se valida aquí porque
   * depende del tenant del request; lo valida el AuthGuard con `isAuthorizedParty`.
   */
  authorizedParty: string | null;
}

/** Abstracción sobre Clerk para poder sustituirla en pruebas. */
export abstract class SessionTokenVerifier {
  abstract verify(token: string): Promise<VerifiedSession | null>;
}

@Injectable()
export class ClerkSessionTokenVerifier extends SessionTokenVerifier {
  private readonly logger = new Logger(ClerkSessionTokenVerifier.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
  }

  async verify(token: string): Promise<VerifiedSession | null> {
    const data = await this.verifyOrNull(token);
    if (!data) return null;

    // Token v2 usa `o.id`; v1 usa `org_id`
    const orgId = data.v === 2 ? data.o?.id : data.org_id;
    return { clerkUserId: data.sub, orgId: orgId ?? null, authorizedParty: data.azp ?? null };
  }

  /**
   * En runtime @clerk/backend 3.x devuelve el payload directo y lanza si el token no es válido,
   * aunque sus tipos declaran `{ data, errors }`. Se aceptan ambas formas.
   *
   * No se pasa `authorizedParties`: Clerk solo admite una lista exacta y cada clínica entra por
   * su propio subdominio. El `azp` se valida en el AuthGuard contra el subdominio del tenant.
   */
  private async verifyOrNull(token: string) {
    try {
      const result = (await verifyToken(token, {
        secretKey: this.config.clerkSecretKey,
      })) as unknown as Record<string, unknown>;
      if ('errors' in result || 'data' in result) {
        const { data, errors } = result as { data?: VerifiedPayload; errors?: Error[] };
        if (errors?.length) {
          this.logger.warn(`Token rechazado: ${errors.map((e) => e.message).join('; ')}`);
          return null;
        }
        return data ?? null;
      }
      return result as VerifiedPayload;
    } catch (error) {
      this.logger.warn(`Token rechazado: ${(error as Error).message}`);
      return null;
    }
  }
}
