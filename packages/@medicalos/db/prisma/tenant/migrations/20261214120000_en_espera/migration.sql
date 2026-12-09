-- Estado "En espera": el paciente llegó y espera a pasar a consulta
ALTER TYPE "AppointmentStatus" ADD VALUE 'WAITING' AFTER 'CONFIRMED';

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "arrived_at" TIMESTAMPTZ(3);

-- Una cita en espera siempre tiene hora de llegada. Se compara como texto porque el valor nuevo
-- del enum no se puede usar en la misma transacción en que se agrega.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_arrival_check"
  CHECK ("status"::text <> 'WAITING' OR "arrived_at" IS NOT NULL);
