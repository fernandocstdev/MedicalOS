import { Inject, Injectable } from '@nestjs/common';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

export interface EmailMessage {
  /** Identifica el envío: repetirlo con la misma llave (en 24 h) no manda otro correo */
  key:      string;
  fromName: string;
  to:       string;
  subject:  string;
  text:     string;
  html:     string;
}

/**
 * - sent: aceptado por el servicio
 * - rejected: este correo no se puede enviar; reintentar no ayuda
 * - unavailable: el servicio falló; se puede reintentar
 * - blocked: límite de envíos o credenciales; no es culpa de este correo
 */
export type EmailResult = 'sent' | 'rejected' | 'unavailable' | 'blocked';

/** Envío de correos con Resend. */
@Injectable()
export class EmailService {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  get enabled(): boolean {
    return this.config.email !== undefined;
  }

  async send({ key, fromName, to, subject, text, html }: EmailMessage): Promise<EmailResult> {
    const { email } = this.config;
    if (!email) return 'blocked';
    try {
      const response = await fetch(RESEND_URL, {
        method:  'POST',
        headers: { authorization: `Bearer ${email.resendApiKey}`, 'content-type': 'application/json', 'idempotency-key': key },
        body:    JSON.stringify({ from: `${displayName(fromName)} <${email.from}>`, to: [to], subject, text, html }),
        signal:  AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return 'sent';
      if (response.status === 409) {
        // Misma llave con otro contenido: el primer intento sí se envió, aunque no nos enteramos
        const body = await response.json().catch(() => null) as { name?: string } | null;
        return body?.name === 'invalid_idempotent_request' ? 'sent' : 'unavailable';
      }
      if ([401, 403, 429].includes(response.status)) return 'blocked';
      return response.status >= 500 ? 'unavailable' : 'rejected';
    } catch {
      return 'unavailable';
    }
  }
}

/** Nombre visible del remitente entre comillas; sin caracteres que permitan alterar el encabezado. */
const displayName = (name: string) => `"${name.replace(/[\p{Cc}"\\<>]/gu, ' ').replace(/\s+/g, ' ').trim()}"`;
