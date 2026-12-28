-- Recordatorios de citas por correo: cada clínica los activa y elige con cuánta anticipación
ALTER TABLE "tenants" ADD COLUMN     "reminders_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reminder_hours_before" INTEGER NOT NULL DEFAULT 24;
