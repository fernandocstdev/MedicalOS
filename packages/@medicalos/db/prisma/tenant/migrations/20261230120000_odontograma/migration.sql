-- Odontograma (ADR 0007): un hallazgo o tratamiento por pieza y superficie, con su historia.

CREATE TYPE "DentalSurface" AS ENUM ('MESIAL', 'DISTAL', 'OCCLUSAL', 'VESTIBULAR', 'LINGUAL');
CREATE TYPE "DentalCondition" AS ENUM ('CARIES', 'FRACTURE', 'PERIAPICAL', 'MOBILITY', 'ROOT_REMNANT', 'UNERUPTED', 'ABSENT', 'RESTORATION', 'SEALANT', 'CROWN', 'ENDODONTICS', 'EXTRACTION', 'IMPLANT', 'PONTIC', 'DENTURE');
CREATE TYPE "DentalStatus" AS ENUM ('EXISTING', 'PLANNED', 'DONE');

CREATE TABLE "dental_chart_entries" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "tooth" SMALLINT NOT NULL,
    "surface" "DentalSurface",
    "condition" "DentalCondition" NOT NULL,
    "status" "DentalStatus" NOT NULL,
    "note" VARCHAR(300),
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),
    "closed_encounter_id" UUID,
    "closed_by_entry_id" UUID,

    CONSTRAINT "dental_chart_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "dental_chart_entries_patient_id_tooth_recorded_at_idx" ON "dental_chart_entries"("patient_id", "tooth", "recorded_at");
CREATE INDEX "dental_chart_entries_encounter_id_idx" ON "dental_chart_entries"("encounter_id");
CREATE INDEX "dental_chart_entries_closed_encounter_id_idx" ON "dental_chart_entries"("closed_encounter_id");
CREATE INDEX "dental_chart_entries_closed_by_entry_id_idx" ON "dental_chart_entries"("closed_by_entry_id");

ALTER TABLE "dental_chart_entries" ADD CONSTRAINT "dental_chart_entries_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dental_chart_entries" ADD CONSTRAINT "dental_chart_entries_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dental_chart_entries" ADD CONSTRAINT "dental_chart_entries_closed_encounter_id_fkey" FOREIGN KEY ("closed_encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dental_chart_entries" ADD CONSTRAINT "dental_chart_entries_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dental_chart_entries" ADD CONSTRAINT "dental_chart_entries_closed_by_entry_id_fkey" FOREIGN KEY ("closed_by_entry_id") REFERENCES "dental_chart_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "dental_chart_entries"
  -- FDI: 8 piezas por cuadrante permanente (1–4) y 5 por temporal (5–8)
  ADD CONSTRAINT "dental_chart_entries_tooth_check" CHECK (
    ("tooth" / 10 BETWEEN 1 AND 4 AND "tooth" % 10 BETWEEN 1 AND 8) OR ("tooth" / 10 BETWEEN 5 AND 8 AND "tooth" % 10 BETWEEN 1 AND 5)),
  ADD CONSTRAINT "dental_chart_entries_surface_check" CHECK (("condition" IN ('CARIES', 'RESTORATION', 'SEALANT')) = ("surface" IS NOT NULL)),
  ADD CONSTRAINT "dental_chart_entries_status_check" CHECK (CASE
    WHEN "condition" IN ('CARIES', 'FRACTURE', 'PERIAPICAL', 'MOBILITY', 'ROOT_REMNANT', 'UNERUPTED', 'ABSENT') THEN "status" = 'EXISTING'
    WHEN "condition" = 'EXTRACTION' THEN "status" <> 'EXISTING'
    ELSE true END),
  ADD CONSTRAINT "dental_chart_entries_closed_check" CHECK (
    ("closed_at" IS NULL) = ("closed_encounter_id" IS NULL) AND ("closed_by_entry_id" IS NULL OR "closed_at" IS NOT NULL));

-- Lo mismo no está vigente dos veces en el mismo lugar
CREATE UNIQUE INDEX "dental_chart_entries_open_surface_key" ON "dental_chart_entries"("patient_id", "tooth", "condition", "status", "surface")
  WHERE "closed_at" IS NULL AND "surface" IS NOT NULL;
CREATE UNIQUE INDEX "dental_chart_entries_open_tooth_key" ON "dental_chart_entries"("patient_id", "tooth", "condition", "status")
  WHERE "closed_at" IS NULL AND "surface" IS NULL;

-- Registrar, quitar, cerrar o reabrir solo desde una consulta sin firmar. Lo registrado no se edita.
-- FOR SHARE: no se cuela un cambio mientras se firma.
CREATE FUNCTION dental_chart_entries_guard() RETURNS trigger AS $$
DECLARE
  targets UUID[];
  target  UUID;
  signed  TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'closed_at' - 'closed_encounter_id' - 'closed_by_entry_id')
       <> (to_jsonb(OLD) - 'closed_at' - 'closed_encounter_id' - 'closed_by_entry_id') THEN
      RAISE EXCEPTION 'dental_chart_immutable: un registro del odontograma no se edita, solo se cierra';
    END IF;
    targets := ARRAY[OLD.closed_encounter_id, NEW.closed_encounter_id];
  ELSIF TG_OP = 'DELETE' THEN
    targets := ARRAY[OLD.encounter_id, OLD.closed_encounter_id];
  ELSE
    targets := ARRAY[NEW.encounter_id, NEW.closed_encounter_id];
  END IF;
  FOREACH target IN ARRAY targets LOOP
    CONTINUE WHEN target IS NULL;
    EXECUTE format('SELECT signed_at FROM %I.encounters WHERE id = $1 FOR SHARE', TG_TABLE_SCHEMA) INTO signed USING target;
    IF signed IS NOT NULL THEN
      RAISE EXCEPTION 'encounter_signed: una consulta firmada no se puede modificar';
    END IF;
  END LOOP;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER dental_chart_entries_guard
  BEFORE INSERT OR UPDATE OR DELETE ON "dental_chart_entries"
  FOR EACH ROW EXECUTE FUNCTION dental_chart_entries_guard();
