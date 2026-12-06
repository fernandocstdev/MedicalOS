import { Inject, Injectable } from '@nestjs/common';
import { verifyToken } from '@clerk/backend';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

export interface VerifiedSession {
  clerkUserId: string;
  /** Organización activa en la sesión (null si el usuario no tiene una activa) */
  orgId:       string | null;
}

/** Abstracción sobre Clerk para poder sustituirla en pruebas. */
export abstract class SessionTokenVerifier {
  abstract verify(token: string): Promise<VerifiedSession | null>;
}

@Injectable()
export class ClerkSessionTokenVerifier extends SessionTokenVerifier {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
  }

  async verify(token: string): Promise<VerifiedSession | null> {
    const data = await this.verifyOrNull(token);
    if (!data) return null;

    // Token v2 usa `o.id`; v1 usa `org_id`
    const orgId = data.v === 2 ? data.o?.id : data.org_id;
    return { clerkUserId: data.sub, orgId: orgId ?? null };
  }

  /** verifyToken devuelve `errors` para tokens vencidos o mal firmados, pero lanza con JWT malformados. */
  private async verifyOrNull(token: string) {
    try {
      const { data, errors } = await verifyToken(token, {
        secretKey:         this.config.clerkSecretKey,
        authorizedParties: this.config.authorizedParties,
      });
      return errors ? null : data;
    } catch {
      return null;
    }
  }
}
