-- CreateEnum
CREATE TYPE "EncounterStatus" AS ENUM ('DRAFT', 'SIGNED');

-- AlterTable
ALTER TABLE "providers" ADD COLUMN     "specialty_id" UUID;

-- CreateTable
CREATE TABLE "specialties" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "search_name" VARCHAR(100) NOT NULL,
    "confidential" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "specialties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_specialty_records" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "specialty_id" UUID NOT NULL,
    "primary_provider_id" UUID NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_specialty_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encounters" (
    "id" UUID NOT NULL,
    "specialty_record_id" UUID NOT NULL,
    "appointment_id" UUID,
    "provider_id" UUID NOT NULL,
    "branch_id" UUID,
    "status" "EncounterStatus" NOT NULL DEFAULT 'DRAFT',
    "started_at" TIMESTAMPTZ(3),
    "reason" VARCHAR(500),
    "current_illness" VARCHAR(5000),
    "physical_exam" VARCHAR(5000),
    "prognosis" VARCHAR(1000),
    "plan" VARCHAR(5000),
    "signed_at" TIMESTAMPTZ(3),
    "signed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "encounters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vital_signs" (
    "id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "weight_kg" DECIMAL(5,2),
    "height_cm" DECIMAL(4,1),
    "systolic" SMALLINT,
    "diastolic" SMALLINT,
    "heart_rate" SMALLINT,
    "respiratory_rate" SMALLINT,
    "temperature_c" DECIMAL(3,1),
    "spo2" SMALLINT,
    "glucose" SMALLINT,
    "measured_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_id" UUID NOT NULL,

    CONSTRAINT "vital_signs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encounter_diagnoses" (
    "id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "cie10_code" VARCHAR(6),
    "description" VARCHAR(300) NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "encounter_diagnoses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encounter_addenda" (
    "id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "content" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encounter_addenda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "specialties_name_key" ON "specialties"("name");

-- CreateIndex
CREATE UNIQUE INDEX "specialties_search_name_key" ON "specialties"("search_name");

-- CreateIndex
CREATE UNIQUE INDEX "patient_specialty_records_patient_id_specialty_id_key" ON "patient_specialty_records"("patient_id", "specialty_id");

-- CreateIndex
CREATE UNIQUE INDEX "encounters_appointment_id_key" ON "encounters"("appointment_id");

-- CreateIndex
CREATE INDEX "encounters_specialty_record_id_created_at_idx" ON "encounters"("specialty_record_id", "created_at");

-- CreateIndex
CREATE INDEX "encounters_provider_id_created_at_idx" ON "encounters"("provider_id", "created_at");

-- CreateIndex
CREATE INDEX "vital_signs_encounter_id_measured_at_idx" ON "vital_signs"("encounter_id", "measured_at");

-- CreateIndex
CREATE INDEX "encounter_diagnoses_cie10_code_idx" ON "encounter_diagnoses"("cie10_code");

-- CreateIndex
CREATE UNIQUE INDEX "encounter_diagnoses_encounter_id_position_key" ON "encounter_diagnoses"("encounter_id", "position");

-- CreateIndex
CREATE INDEX "encounter_addenda_encounter_id_created_at_idx" ON "encounter_addenda"("encounter_id", "created_at");

-- AddForeignKey
ALTER TABLE "providers" ADD CONSTRAINT "providers_specialty_id_fkey" FOREIGN KEY ("specialty_id") REFERENCES "specialties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_specialty_records" ADD CONSTRAINT "patient_specialty_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_specialty_records" ADD CONSTRAINT "patient_specialty_records_specialty_id_fkey" FOREIGN KEY ("specialty_id") REFERENCES "specialties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_specialty_records" ADD CONSTRAINT "patient_specialty_records_primary_provider_id_fkey" FOREIGN KEY ("primary_provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_specialty_record_id_fkey" FOREIGN KEY ("specialty_record_id") REFERENCES "patient_specialty_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_signed_by_id_fkey" FOREIGN KEY ("signed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounter_diagnoses" ADD CONSTRAINT "encounter_diagnoses_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounter_addenda" ADD CONSTRAINT "encounter_addenda_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounter_addenda" ADD CONSTRAINT "encounter_addenda_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Restricciones que Prisma no modela
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_signature_check"
  CHECK (("status" = 'SIGNED') = ("signed_at" IS NOT NULL) AND ("signed_at" IS NULL) = ("signed_by_id" IS NULL));

-- Un profesional tiene a lo más una consulta abierta sin cita por apartado (doble clic en "Iniciar consulta")
CREATE UNIQUE INDEX "encounters_open_walk_in_key" ON "encounters"("specialty_record_id", "provider_id")
  WHERE "appointment_id" IS NULL AND "status" = 'DRAFT';

CREATE UNIQUE INDEX "encounter_diagnoses_primary_key" ON "encounter_diagnoses"("encounter_id") WHERE "is_primary";

-- Mismos rangos que VITAL_RANGES en @medicalos/validations
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_ranges_check" CHECK (
  ("weight_kg"        IS NULL OR "weight_kg"        BETWEEN 0.3 AND 500) AND
  ("height_cm"        IS NULL OR "height_cm"        BETWEEN 20 AND 260) AND
  ("systolic"         IS NULL OR "systolic"         BETWEEN 40 AND 300) AND
  ("diastolic"        IS NULL OR "diastolic"        BETWEEN 20 AND 200) AND
  ("heart_rate"       IS NULL OR "heart_rate"       BETWEEN 20 AND 300) AND
  ("respiratory_rate" IS NULL OR "respiratory_rate" BETWEEN 4 AND 120) AND
  ("temperature_c"    IS NULL OR "temperature_c"    BETWEEN 30 AND 45) AND
  ("spo2"             IS NULL OR "spo2"             BETWEEN 30 AND 100) AND
  ("glucose"          IS NULL OR "glucose"          BETWEEN 10 AND 1000)
);
-- La presión va completa (sistólica y diastólica) y toda toma tiene al menos un dato
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_pressure_check"
  CHECK (("systolic" IS NULL) = ("diastolic" IS NULL) AND ("systolic" IS NULL OR "systolic" > "diastolic"));
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_not_empty_check" CHECK (
  num_nonnulls("weight_kg", "height_cm", "systolic", "heart_rate", "respiratory_rate", "temperature_c", "spo2", "glucose") > 0
);

-- Una consulta firmada no se modifica ni se borra (NOM-004); se corrige con adendas.
CREATE FUNCTION encounters_block_signed() RETURNS trigger AS $$
BEGIN
  IF OLD.signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'encounter_signed: una consulta firmada no se puede modificar';
  END IF;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER encounters_signed_immutable
  BEFORE UPDATE OR DELETE ON "encounters"
  FOR EACH ROW EXECUTE FUNCTION encounters_block_signed();

-- Lo mismo para sus signos vitales y diagnósticos. FOR SHARE: no se cuela un cambio mientras se firma.
CREATE FUNCTION encounter_children_block_signed() RETURNS trigger AS $$
DECLARE
  target UUID;
  signed TIMESTAMPTZ;
BEGIN
  FOREACH target IN ARRAY CASE TG_OP
    WHEN 'INSERT' THEN ARRAY[NEW.encounter_id]
    WHEN 'DELETE' THEN ARRAY[OLD.encounter_id]
    ELSE ARRAY[OLD.encounter_id, NEW.encounter_id] END
  LOOP
    EXECUTE format('SELECT signed_at FROM %I.encounters WHERE id = $1 FOR SHARE', TG_TABLE_SCHEMA) INTO signed USING target;
    IF signed IS NOT NULL THEN
      RAISE EXCEPTION 'encounter_signed: una consulta firmada no se puede modificar';
    END IF;
  END LOOP;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER vital_signs_signed_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON "vital_signs"
  FOR EACH ROW EXECUTE FUNCTION encounter_children_block_signed();
CREATE TRIGGER encounter_diagnoses_signed_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON "encounter_diagnoses"
  FOR EACH ROW EXECUTE FUNCTION encounter_children_block_signed();

-- Adendas: solo se agregan, y solo a consultas firmadas
CREATE FUNCTION encounter_addenda_guard() RETURNS trigger AS $$
DECLARE
  signed TIMESTAMPTZ;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'encounter_addenda es append-only: % no permitido', TG_OP;
  END IF;
  EXECUTE format('SELECT signed_at FROM %I.encounters WHERE id = $1', TG_TABLE_SCHEMA) INTO signed USING NEW.encounter_id;
  IF signed IS NULL THEN
    RAISE EXCEPTION 'encounter_not_signed: solo una consulta firmada lleva adendas';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER encounter_addenda_append_only
  BEFORE INSERT OR UPDATE OR DELETE ON "encounter_addenda"
  FOR EACH ROW EXECUTE FUNCTION encounter_addenda_guard();

-- Catálogo base de especialidades
INSERT INTO "specialties" ("id", "name", "search_name", "confidential") VALUES
  (gen_random_uuid(), 'Medicina general', 'medicina general', false),
  (gen_random_uuid(), 'Pediatría',        'pediatria',        false),
  (gen_random_uuid(), 'Ginecología',      'ginecologia',      false),
  (gen_random_uuid(), 'Odontología',      'odontologia',      false),
  (gen_random_uuid(), 'Psicología',       'psicologia',       true),
  (gen_random_uuid(), 'Nutrición',        'nutricion',        false),
  (gen_random_uuid(), 'Fisioterapia',     'fisioterapia',     false),
  (gen_random_uuid(), 'Dermatología',     'dermatologia',     false);

-- Especialidad de los médicos existentes, a partir del texto libre. Las que no están en el catálogo se
-- agregan; las de psicología y psiquiatría, como confidenciales. Mismas reglas que specialties.service.ts.
CREATE FUNCTION pg_temp.specialty_key(value TEXT) RETURNS TEXT AS $$
  SELECT CASE
    WHEN k IN ('medico general', 'medica general', 'medicina gral', 'general') THEN 'medicina general'
    WHEN k = 'pediatra' THEN 'pediatria'
    WHEN k IN ('ginecologo', 'ginecologa', 'ginecologia y obstetricia') THEN 'ginecologia'
    WHEN k IN ('odontologo', 'odontologa', 'dentista') THEN 'odontologia'
    WHEN k IN ('psicologo', 'psicologa') THEN 'psicologia'
    WHEN k IN ('nutriologo', 'nutriologa', 'nutriologia', 'nutricionista') THEN 'nutricion'
    WHEN k IN ('fisioterapeuta') THEN 'fisioterapia'
    WHEN k IN ('dermatologo', 'dermatologa') THEN 'dermatologia'
    ELSE k END
  FROM (SELECT translate(lower(trim(regexp_replace(value, '\s+', ' ', 'g'))), 'áéíóúüñ', 'aeiouun') AS k) AS t;
$$ LANGUAGE sql;

INSERT INTO "specialties" ("id", "name", "search_name", "confidential")
SELECT DISTINCT ON (pg_temp.specialty_key("specialty"))
  gen_random_uuid(), trim("specialty"), pg_temp.specialty_key("specialty"), pg_temp.specialty_key("specialty") ~ 'psi(c|q)'
FROM "providers"
ORDER BY pg_temp.specialty_key("specialty"), "created_at"
ON CONFLICT DO NOTHING;

UPDATE "providers" SET "specialty_id" = s."id"
FROM "specialties" s WHERE s."search_name" = pg_temp.specialty_key("providers"."specialty");
