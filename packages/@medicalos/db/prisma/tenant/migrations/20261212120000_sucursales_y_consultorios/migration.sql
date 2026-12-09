-- Sucursales y consultorios. Cada turno del horario semanal dice en qué sucursal (y opcionalmente
-- en qué consultorio) atiende el médico; las citas heredan la sucursal y el consultorio del turno.

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "address" VARCHAR(300),
    "phone" CHAR(10),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "branches_name_key" ON "branches"("name");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_branch_id_name_key" ON "rooms"("branch_id", "name");

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Toda clínica tiene al menos una sucursal: la que ya existía antes de este cambio.
-- También corre al crear una clínica nueva (se aplican las migraciones al schema vacío).
INSERT INTO "branches" ("id", "name", "updated_at") VALUES (gen_random_uuid(), 'Principal', CURRENT_TIMESTAMP);

-- Horarios y citas existentes quedan en la sucursal Principal, sin consultorio
ALTER TABLE "schedules" ADD COLUMN "branch_id" UUID, ADD COLUMN "room_id" UUID;
ALTER TABLE "appointments" ADD COLUMN "branch_id" UUID, ADD COLUMN "room_id" UUID;
UPDATE "schedules" SET "branch_id" = (SELECT "id" FROM "branches" LIMIT 1);
UPDATE "appointments" SET "branch_id" = (SELECT "id" FROM "branches" LIMIT 1);
ALTER TABLE "schedules" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "appointments" ALTER COLUMN "branch_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "appointments_branch_id_starts_at_idx" ON "appointments"("branch_id", "starts_at");

-- CreateIndex
CREATE INDEX "schedules_room_id_day_of_week_idx" ON "schedules"("room_id", "day_of_week");

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Restricciones que Prisma no modela (viven solo aquí):

-- Un teléfono de sucursal son 10 dígitos
ALTER TABLE "branches" ADD CONSTRAINT "branches_phone_check" CHECK ("phone" ~ '^[0-9]{10}$');

-- Dos médicos no pueden tener el mismo consultorio en turnos que se empalmen el mismo día.
-- Las horas `HH:mm` se convierten a minutos del día para comparar rangos.
ALTER TABLE "schedules"
  ADD CONSTRAINT "schedules_room_no_overlap"
  EXCLUDE USING gist (
    "room_id" WITH =,
    "day_of_week" WITH =,
    int4range(
      substr("start_time", 1, 2)::int * 60 + substr("start_time", 4, 2)::int,
      substr("end_time", 1, 2)::int * 60 + substr("end_time", 4, 2)::int
    ) WITH &&
  )
  WHERE ("room_id" IS NOT NULL AND "is_active");

-- Un consultorio no puede tener dos citas activas que se empalmen (garantía final si cambia un horario)
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_room_no_overlap"
  EXCLUDE USING gist ("room_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("room_id" IS NOT NULL AND "status" <> 'CANCELLED');
