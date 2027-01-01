import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { Button } from '@/components/ui/button';
import { getMe } from '@/lib/session';
import { faqFor } from '@/lib/support';
import { Faq } from './faq';

/** Preguntas frecuentes sobre el sistema, según el rol de quien entra, y a quién acudir si no basta. */
export default async function SupportPage() {
  const { user, tenant } = await getMe();
  const isAdmin = hasRole(user.role, CLINIC_SETTINGS_ROLES);
  const email   = process.env.SUPPORT_EMAIL?.trim();
  const subject = encodeURIComponent(`${tenant.name} (${tenant.slug}): soporte`);

  return (
    <div className="mx-auto flex max-w-170 flex-col gap-6.5 text-sm">
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Soporte</h1>
        <p className="text-muted-foreground">Respuestas a las dudas más comunes sobre MedicalOS.</p>
      </header>
      <Faq topics={faqFor(user.role)} />
      <section aria-labelledby="contacto" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3.5">
        <div className="min-w-0 flex-1 basis-72">
          <h2 id="contacto" className="font-medium">¿No encontraste tu respuesta?</h2>
          <p className="text-xs text-muted-foreground">
            {email ? 'Escríbenos qué querías hacer y qué viste en la pantalla. No incluyas datos de tus pacientes.'
              : isAdmin ? 'Contacta a tu asesor de MedicalOS.'
              : 'Pregunta al administrador de tu clínica.'}
          </p>
        </div>
        {email && <Button asChild variant="outline"><a href={`mailto:${email}?subject=${subject}`}>Escribir a soporte</a></Button>}
      </section>
    </div>
  );
}
