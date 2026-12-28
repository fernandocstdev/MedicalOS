export interface ReminderEmailData {
  clinicName:  string;
  /** Solo el nombre: basta para saludar */
  patientName: string;
  doctorName:  string;
  startsAt:    Date;
  timeZone:    string;
  branch:      { name: string; address: string | null; phone: string | null };
  /** Aviso de privacidad de la clínica, si está publicado */
  privacyUrl:  string | null;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3');

/**
 * Recordatorio de una cita. El correo puede verlo alguien más: nunca lleva el motivo, el servicio ni la especialidad,
 * y el asunto no menciona al médico.
 */
export function reminderEmail(data: ReminderEmailData): { subject: string; text: string; html: string } {
  const { clinicName, branch, timeZone, startsAt } = data;
  const day  = new Intl.DateTimeFormat('es-MX', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(startsAt);
  const time = new Intl.DateTimeFormat('es-MX', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(startsAt);

  const rows: [string, string][] = [
    ['Fecha', day],
    ['Hora', `${time} h`],
    ['Con', data.doctorName],
    ['Lugar', branch.address ? `${branch.name}, ${branch.address}` : branch.name],
  ];
  const contact = branch.phone
    ? `Si necesitas cambiarla o cancelarla, llama al ${formatPhone(branch.phone)}.`
    : 'Si necesitas cambiarla o cancelarla, comunícate con la clínica.';
  const optOut = 'Este correo es automático; no lo respondas. Si no quieres recibir recordatorios, avisa a la clínica.';

  const text = [
    `Hola, ${data.patientName}:`, `Te recordamos tu cita en ${clinicName}.`,
    rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
    contact, optOut,
    ...(data.privacyUrl ? [`Aviso de privacidad: ${data.privacyUrl}`] : []),
  ].join('\n\n');

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:520px;margin:0 auto;padding:24px;background:#ffffff;border-radius:12px;font-size:16px;line-height:1.5">
<p style="margin:0 0 16px;font-weight:bold">${e(clinicName)}</p>
<p style="margin:0 0 8px">Hola, ${e(data.patientName)}:</p>
<p style="margin:0 0 16px">Te recordamos tu cita.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:16px">
${rows.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0;color:#52525b;vertical-align:top">${label}</td><td style="padding:4px 0;font-weight:bold">${e(value)}</td></tr>`).join('\n')}
</table>
<p style="margin:0 0 24px">${e(contact)}</p>
<p style="margin:0;font-size:13px;color:#52525b">${optOut}${data.privacyUrl ? ` <a href="${e(data.privacyUrl)}" style="color:#52525b">Aviso de privacidad</a>` : ''}</p>
</div>
</body></html>`;

  return { subject: `Recordatorio de tu cita: ${day}, ${time} h`, text, html };
}
