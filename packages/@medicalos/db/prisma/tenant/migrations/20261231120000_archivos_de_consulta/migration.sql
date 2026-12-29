-- Archivos ligados a una consulta: los de una especialidad confidencial solo los leen sus profesionales.

ALTER TYPE "PatientFileCategory" ADD VALUE 'XRAY' AFTER 'STUDY';
ALTER TYPE "PatientFileCategory" ADD VALUE 'PHOTO' AFTER 'XRAY';

ALTER TABLE "patient_files"
  ADD COLUMN "encounter_id" UUID,
  ADD COLUMN "tooth" SMALLINT;

CREATE INDEX "patient_files_encounter_id_idx" ON "patient_files"("encounter_id");
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "patient_files"
  -- La pieza (FDI, como en el odontograma) solo en los de una consulta
  ADD CONSTRAINT "patient_files_tooth_check" CHECK ("tooth" IS NULL OR ("encounter_id" IS NOT NULL AND (
    ("tooth" / 10 BETWEEN 1 AND 4 AND "tooth" % 10 BETWEEN 1 AND 8) OR ("tooth" / 10 BETWEEN 5 AND 8 AND "tooth" % 10 BETWEEN 1 AND 5))));
