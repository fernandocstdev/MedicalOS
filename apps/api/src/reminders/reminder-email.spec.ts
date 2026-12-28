import { reminderEmail, type ReminderEmailData } from './reminder-email';

const DATA: ReminderEmailData = {
  clinicName: 'Clínica <b>ABC</b>', patientName: 'Ana', doctorName: 'Laura Méndez',
  startsAt: new Date('2026-12-30T15:00:00Z'), timeZone: 'America/Mexico_City',
  branch: { name: 'Centro', address: 'Av. Juárez 1', phone: '5512345678' }, privacyUrl: null,
};

describe('reminderEmail', () => {
  it('usa la hora de la clínica y da el teléfono para cambiarla', () => {
    const { subject, text } = reminderEmail(DATA);
    expect(subject).toBe('Recordatorio de tu cita: miércoles, 30 de diciembre, 09:00 h');
    expect(text).toContain('Lugar: Centro, Av. Juárez 1');
    expect(text).toContain('llama al 55 1234 5678');
    expect(reminderEmail({ ...DATA, timeZone: 'America/Tijuana' }).subject).toContain('07:00');
  });

  it('escapa los datos en el HTML', () => {
    const { html } = reminderEmail(DATA);
    expect(html).not.toContain('<b>');
    expect(html).toContain('Clínica &#60;b&#62;ABC');
  });

  it('sin teléfono ni domicilio sigue siendo claro; enlaza el aviso si está publicado', () => {
    const { text, html } = reminderEmail({ ...DATA, branch: { name: 'Centro', address: null, phone: null }, privacyUrl: 'https://abc.medicalos.mx/aviso-de-privacidad' });
    expect(text).toContain('comunícate con la clínica');
    expect(text).not.toContain('null');
    expect(html).toContain('href="https://abc.medicalos.mx/aviso-de-privacidad"');
  });
});
