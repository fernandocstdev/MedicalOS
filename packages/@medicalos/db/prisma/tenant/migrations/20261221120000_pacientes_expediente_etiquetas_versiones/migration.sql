-- Número de expediente visible, etiquetas de la clínica y versiones de los antecedentes

-- Número de expediente: consecutivo de la clínica. Los pacientes existentes se numeran por antigüedad.
ALTER TABLE "patients" ADD COLUMN "record_number" INTEGER;
UPDATE "patients" SET "record_number" = numbered."n"
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS "n" FROM "patients") AS numbered
WHERE "patients"."id" = numbered."id";
CREATE SEQUENCE "patients_record_number_seq" AS INTEGER OWNED BY "patients"."record_number";
SELECT setval('"patients_record_number_seq"', COALESCE((SELECT max("record_number") FROM "patients"), 0) + 1, false);
ALTER TABLE "patients"
  ALTER COLUMN "record_number" SET DEFAULT nextval('"patients_record_number_seq"'),
  ALTER COLUMN "record_number" SET NOT NULL;
CREATE UNIQUE INDEX "patients_record_number_key" ON "patients"("record_number");
CREATE INDEX "patients_created_at_idx" ON "patients"("created_at");

-- Etiquetas
CREATE TABLE "patient_tags" (
    "id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_tags_pkey" PRIMARY KEY ("id")
);
-- "VIP" y "vip" son la misma
CREATE UNIQUE INDEX "patient_tags_name_lower_key" ON "patient_tags"(lower("name"));

CREATE TABLE "_PatientToPatientTag" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL
);
CREATE UNIQUE INDEX "_PatientToPatientTag_AB_unique" ON "_PatientToPatientTag"("A", "B");
CREATE INDEX "_PatientToPatientTag_B_index" ON "_PatientToPatientTag"("B");
ALTER TABLE "_PatientToPatientTag" ADD CONSTRAINT "_PatientToPatientTag_A_fkey" FOREIGN KEY ("A") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_PatientToPatientTag" ADD CONSTRAINT "_PatientToPatientTag_B_fkey" FOREIGN KEY ("B") REFERENCES "patient_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Versiones de los antecedentes: una copia completa cada vez que cambian
CREATE TABLE "patient_history_versions" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "data" JSONB NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_history_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "patient_history_versions_data_check" CHECK (jsonb_typeof("data") = 'object')
);
CREATE INDEX "patient_history_versions_patient_id_created_at_idx" ON "patient_history_versions"("patient_id", "created_at");
ALTER TABLE "patient_history_versions" ADD CONSTRAINT "patient_history_versions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patient_history_versions" ADD CONSTRAINT "patient_history_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Lo capturado hasta hoy es la primera versión
INSERT INTO "patient_history_versions" ("id", "patient_id", "data", "created_by_id", "created_at")
SELECT gen_random_uuid(), h."patient_id", to_jsonb(h) - ARRAY['patient_id', 'updated_by_id', 'updated_at'], h."updated_by_id", h."updated_at"
FROM "patient_medical_history" AS h;

-- La guarda la base y no la API: así ningún camino de escritura puede saltársela
CREATE FUNCTION patient_history_snapshot() RETURNS trigger AS $$
DECLARE
  meta CONSTANT text[] := ARRAY['patient_id', 'updated_by_id', 'updated_at'];
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) - meta = to_jsonb(OLD) - meta THEN
    RETURN NULL;
  END IF;
  EXECUTE format('INSERT INTO %I.patient_history_versions (id, patient_id, data, created_by_id, created_at) VALUES (gen_random_uuid(), $1, $2, $3, $4)', TG_TABLE_SCHEMA)
    USING NEW.patient_id, to_jsonb(NEW) - meta, NEW.updated_by_id, NEW.updated_at;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER patient_medical_history_snapshot
  AFTER INSERT OR UPDATE ON "patient_medical_history"
  FOR EACH ROW EXECUTE FUNCTION patient_history_snapshot();

CREATE FUNCTION patient_history_versions_guard() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'history_immutable: % no permitido en %', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER patient_history_versions_append_only
  BEFORE UPDATE OR DELETE ON "patient_history_versions"
  FOR EACH ROW EXECUTE FUNCTION patient_history_versions_guard();
