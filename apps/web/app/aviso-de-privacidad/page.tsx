import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api-client';
import { formatPhone } from '@/lib/patients';
import { getPrivacyNotice } from '@/lib/privacy-notice';

export const metadata: Metadata = { title: 'Aviso de privacidad' };

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'America/Mexico_City' });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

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
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="mb-2 text-[28px] leading-tight font-semibold">Aviso de privacidad</h1>
        <p className="text-muted-foreground">
          {notice.clinicName} aún no ha publicado su aviso de privacidad. Solicítalo directamente en la clínica.
        </p>
      </main>
    );
  }

  const responsable = notice.legalName!;
  const contact = (
    <>
      el correo <a className="text-primary underline" href={`mailto:${notice.privacyEmail}`}>{notice.privacyEmail}</a>
      {notice.privacyPhone && <> o el teléfono {formatPhone(notice.privacyPhone)}</>}
    </>
  );

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-12 leading-relaxed">
      <header>
        <h1 className="text-[28px] leading-tight font-semibold">Aviso de privacidad integral</h1>
        <p className="text-muted-foreground">{notice.clinicName}</p>
      </header>

      <Section title="Responsable de tus datos">
        <p>
          {responsable}, con domicilio en {notice.privacyAddress} ({notice.clinicName}), es responsable del
          tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en
          Posesión de los Particulares.
        </p>
      </Section>

      <Section title="Datos que recabamos">
        <p>Para atenderte recabamos:</p>
        <ul className="list-disc pl-6">
          <li>Datos de identificación y contacto: nombre, fecha de nacimiento, sexo, CURP, teléfono, correo electrónico, domicilio, ocupación, estado civil, contacto de emergencia, fotografía y, en su caso, copia de tu identificación o póliza de seguro.</li>
          <li>
            <strong>Datos personales sensibles</strong> sobre tu estado de salud: antecedentes, padecimientos,
            diagnósticos, tratamientos, recetas, resultados de estudios e imágenes clínicas.
          </li>
          <li>Datos de pago de los servicios que recibes.</li>
        </ul>
      </Section>

      <Section title="Para qué usamos tus datos">
        <p>Usamos tus datos para las siguientes finalidades, necesarias para la relación contigo:</p>
        <ul className="list-disc pl-6">
          <li>Brindarte atención médica, diagnóstico y tratamiento.</li>
          <li>Integrar y conservar tu expediente clínico como lo exige la NOM-004-SSA3-2012.</li>
          <li>Agendar, confirmar y recordarte tus citas.</li>
          <li>Cobrar y, en su caso, facturar los servicios.</li>
          <li>Cumplir obligaciones legales ante autoridades sanitarias.</li>
        </ul>
        <p>No usamos tus datos para mercadotecnia, publicidad ni otras finalidades secundarias.</p>
      </Section>

      <Section title="Con quién compartimos tus datos">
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

      <Section title="Tus derechos ARCO y revocación del consentimiento">
        <p>
          Puedes solicitar el acceso, rectificación, cancelación u oposición al tratamiento de tus datos
          (derechos ARCO), o revocar tu consentimiento, escribiendo a {contact}. Indica tu nombre, un medio para
          responderte, una identificación oficial y la descripción de lo que solicitas. Responderemos en los
          plazos que establece la ley.
        </p>
        <p>
          Algunos datos del expediente clínico deben conservarse por un mínimo de cinco años por disposición
          de la NOM-004-SSA3-2012, aun si solicitas su cancelación; en ese caso se bloquean y solo se usan para
          cumplir esa obligación.
        </p>
      </Section>

      <Section title="Cambios a este aviso">
        <p>
          Cualquier cambio a este aviso se publicará en esta misma página.
          {notice.updatedAt && <> Última actualización: {dateFormat.format(new Date(notice.updatedAt))}.</>}
        </p>
      </Section>
    </main>
  );
}
