-- Recordatorios enviados a los pacientes. La llave única impide enviar dos veces el mismo horario de una cita.

CREATE TYPE "ReminderStatus" AS ENUM ('SENDING', 'RETRY', 'SENT', 'FAILED');

CREATE TABLE "appointment_reminders" (
    "id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'SENDING',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appointment_reminders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "appointment_reminders_appointment_id_starts_at_key" ON "appointment_reminders"("appointment_id", "starts_at");
CREATE INDEX "appointments_starts_at_idx" ON "appointments"("starts_at");
ALTER TABLE "appointment_reminders" ADD CONSTRAINT "appointment_reminders_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
