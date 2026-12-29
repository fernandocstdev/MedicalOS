import { MailIcon } from 'lucide-react';
import { CLINIC_SETTINGS_ROLES, hasRole } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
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
    <>
      <PageHeader title="Soporte" description="Respuestas a las dudas más comunes sobre MedicalOS." />
      <Faq topics={faqFor(user.role)} />
      <section aria-labelledby="contacto" className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted/60 p-5 text-sm dark:bg-muted">
        <div className="max-w-prose">
          <h2 id="contacto" className="text-base font-semibold">¿No encontraste tu respuesta?</h2>
          <p className="mt-1 text-muted-foreground">
            {email ? 'Escríbenos qué querías hacer y qué viste en la pantalla. No incluyas nombres ni datos de tus pacientes.'
              : isAdmin ? 'Contacta a tu asesor de MedicalOS.'
              : 'Pregunta al administrador de tu clínica.'}
          </p>
        </div>
        {email && <Button asChild variant="outline"><a href={`mailto:${email}?subject=${subject}`}><MailIcon /> Escribir a soporte</a></Button>}
      </section>
    </>
  );
}
