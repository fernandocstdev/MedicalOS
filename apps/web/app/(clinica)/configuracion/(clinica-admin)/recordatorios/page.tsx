import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { apiFetch } from '@/lib/api-client';
import type { ReminderSettings } from '@/lib/reminders';
import { ReminderForm } from './reminder-form';

/** Recordatorios de citas por correo. */
export default async function RemindersPage() {
  const settings = await apiFetch<ReminderSettings>('/clinic/reminders');
  return (
    <>
      <PageHeader title="Recordatorios" description="Avisa a tus pacientes por correo antes de su cita." />
      {!settings.available && (
        <Alert className="mb-4">
          <AlertTitle>Envío de correos no disponible</AlertTitle>
          <AlertDescription>Falta configurar el servicio de correo de MedicalOS. Mientras tanto no se envían recordatorios.</AlertDescription>
        </Alert>
      )}
      <ReminderForm settings={settings} />
    </>
  );
}
