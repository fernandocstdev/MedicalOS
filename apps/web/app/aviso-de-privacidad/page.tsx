import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { ApiError } from '@/lib/api-client';
import { formatPhone } from '@/lib/patients';
import { getPrivacyNotice } from '@/lib/privacy-notice';
import { cn } from '@/lib/utils';
import { NoticeIndex, NoticeIndexMenu } from './notice-index';

export const metadata: Metadata = { title: 'Aviso de privacidad' };

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'America/Mexico_City' });

const SECTIONS = {
  responsable:      'Responsable de tus datos',
  datos:            'Datos que recabamos',
  finalidades:      'Para qué usamos tus datos',
  transferencias:   'Con quién compartimos tus datos',
  'derechos-arco':  'Tus derechos ARCO y revocación del consentimiento',
  cambios:          'Cambios a este aviso',
};
const LINKS = Object.entries(SECTIONS).map(([id, title]) => ({ id, title }));

function Section({ id, children }: { id: keyof typeof SECTIONS; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-2.5 lg:scroll-mt-10">
      <h2 className="text-lg font-semibold tracking-[-0.01em] text-balance">{SECTIONS[id]}</h2>
      {children}
    </section>
  );
}

const List = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted-foreground/60">{children}</ul>
);

/** El nombre de la clínica sobre el fondo, porque el aviso es suyo, y a la derecha el panel con el texto. */
function Shell({ clinicName, side, children }: { clinicName: string; side?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background lg:flex-row lg:p-2.5">
      <aside className="flex min-w-0 flex-col gap-7 px-5 py-4 sm:px-10 lg:sticky lg:top-2.5 lg:h-[calc(100svh-1.25rem)] lg:w-72.5 lg:shrink-0 lg:overflow-y-auto lg:px-4.5 print:hidden">
        <p className="text-base font-semibold tracking-[-0.01em] wrap-anywhere">{clinicName}</p>
        {side}
        <MedicalOsLogo className="mt-auto max-lg:hidden" />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col rounded-t-2xl bg-panel px-5 pt-7 pb-8 shadow-panel sm:px-10 lg:rounded-2xl lg:pt-16 lg:pb-18 print:bg-transparent print:p-0 print:shadow-none">
        {children}
        <MedicalOsLogo className="mx-auto mt-10 w-full max-w-155 lg:hidden print:hidden" />
      </main>
    </div>
  );
}

const MedicalOsLogo = ({ className }: { className?: string }) => (
  <Logo className={cn('gap-1.5 [&>svg]:text-muted-foreground [&>svg:first-child]:size-4.5 [&>svg:last-child]:h-[9px]', className)} />
);

/**
 * Aviso de privacidad integral de la clínica, armado con los datos del responsable que captura
 * el administrador. Es público: el paciente lo consulta antes de otorgar su consentimiento.
 * El texto base es una plantilla que cada clínica debe validar con su asesor legal.
 */
export default async function PrivacyNoticePage() {
  let notice;
  try {
    notice = await getPrivacyNotice();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  if (!notice.complete) {
    return (
      <Shell clinicName={notice.clinicName}>
        <div className="mx-auto w-full max-w-155 lg:my-auto lg:max-w-95">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Aviso de privacidad</h1>
          <p className="mt-1.5 text-base text-pretty text-muted-foreground wrap-anywhere">
            {notice.clinicName} aún no ha publicado su aviso de privacidad. Solicítalo directamente en la clínica.
          </p>
        </div>
      </Shell>
    );
  }

  const responsable = notice.legalName!;
  const updated = notice.updatedAt && dateFormat.format(new Date(notice.updatedAt));
  const email = <a className="link wrap-anywhere" href={`mailto:${notice.privacyEmail}`}>{notice.privacyEmail}</a>;
  const phone = notice.privacyPhone && (
    <a className="link whitespace-nowrap" href={`tel:+52${notice.privacyPhone}`}>{formatPhone(notice.privacyPhone)}</a>
  );

  return (
    <Shell
      clinicName={notice.clinicName}
      side={
        <div className="flex flex-1 flex-col justify-between gap-7 max-lg:hidden">
          <NoticeIndex links={LINKS} />
          <div>
            <p className="text-muted-foreground">Contacto para tus datos</p>
            <p>{email}</p>
            {phone && <p>{phone}</p>}
          </div>
        </div>
      }
    >
      <div className="mx-auto w-full max-w-155">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Aviso de privacidad integral</h1>
          <p className="hidden text-muted-foreground print:block">{notice.clinicName}</p>
          {updated && <p className="mt-1 text-muted-foreground">Actualizado el {updated}</p>}
        </header>
        <NoticeIndexMenu links={LINKS} />
        <div className="flex flex-col gap-8 text-[0.9375rem] leading-relaxed text-pretty wrap-anywhere">
          <Section id="responsable">
            <p>
              {responsable}, con domicilio en {notice.privacyAddress} ({notice.clinicName}), es responsable del
              tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en
              Posesión de los Particulares.
            </p>
          </Section>

          <Section id="datos">
            <p>Para atenderte recabamos:</p>
            <List>
              <li>Datos de identificación y contacto: nombre, fecha de nacimiento, sexo, CURP, teléfono, correo electrónico, domicilio, ocupación, estado civil, contacto de emergencia, fotografía y, en su caso, copia de tu identificación o póliza de seguro.</li>
              <li>
                <strong className="font-semibold">Datos personales sensibles</strong> sobre tu estado de salud: antecedentes, padecimientos,
                diagnósticos, tratamientos, recetas, resultados de estudios e imágenes clínicas.
              </li>
              <li>Datos de pago de los servicios que recibes.</li>
            </List>
          </Section>

          <Section id="finalidades">
            <p>Usamos tus datos para las siguientes finalidades, necesarias para la relación contigo:</p>
            <List>
              <li>Brindarte atención médica, diagnóstico y tratamiento.</li>
              <li>Integrar y conservar tu expediente clínico como lo exige la NOM-004-SSA3-2012.</li>
              <li>Agendar, confirmar y recordarte tus citas.</li>
              <li>Cobrar y, en su caso, facturar los servicios.</li>
              <li>Cumplir obligaciones legales ante autoridades sanitarias.</li>
            </List>
            <p>No usamos tus datos para mercadotecnia, publicidad ni otras finalidades secundarias.</p>
          </Section>

          <Section id="transferencias">
            <p>
              Solo compartimos tus datos sin tu consentimiento en los casos que la ley lo permite, por ejemplo cuando
              es necesario para tu diagnóstico o atención médica, o cuando lo requiere una autoridad competente.
              Cualquier otra transferencia requerirá tu consentimiento previo.
            </p>
            <p>
              Tu información se almacena en MedicalOS, plataforma tecnológica que la trata únicamente por cuenta y
              bajo las instrucciones de {responsable}, con medidas de seguridad administrativas, técnicas y físicas.
            </p>
          </Section>

          <Section id="derechos-arco">
            <p>
              Puedes solicitar el acceso, rectificación, cancelación u oposición al tratamiento de tus datos
              (derechos ARCO), o revocar tu consentimiento, escribiendo al correo {email}
              {phone && <> o el teléfono {phone}</>}. Indica tu nombre, un medio para
              responderte, una identificación oficial y la descripción de lo que solicitas. Responderemos en los
              plazos que establece la ley.
            </p>
            <p>
              Algunos datos del expediente clínico deben conservarse por un mínimo de cinco años por disposición
              de la NOM-004-SSA3-2012, aun si solicitas su cancelación; en ese caso se bloquean y solo se usan para
              cumplir esa obligación.
            </p>
          </Section>

          <Section id="cambios">
            <p>
              Cualquier cambio a este aviso se publicará en esta misma página.
              {updated && <> Última actualización: {updated}.</>}
            </p>
          </Section>
        </div>
      </div>
    </Shell>
  );
}
