-- Resultados de una orden de estudios: varios archivos por orden, cada uno dice cuáles de sus estudios trae

ALTER TABLE "patient_files" ADD COLUMN "study_items" INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE "patient_files" DROP CONSTRAINT "patient_files_document_check";
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_document_check" CHECK (
  ("document_id" IS NULL AND cardinality("study_items") = 0)
  OR ("document_id" IS NOT NULL AND "encounter_id" IS NOT NULL AND (
    ("category" = 'CONSENT' AND cardinality("study_items") = 0)
    OR ("category" IN ('STUDY', 'XRAY') AND cardinality("study_items") > 0)
  ))
);
-- Uno solo vigente por documento sigue valiendo para los consentimientos
DROP INDEX "patient_files_signed_document_key";
CREATE UNIQUE INDEX "patient_files_signed_document_key" ON "patient_files"("document_id") WHERE "removed_at" IS NULL AND "category" = 'CONSENT';
CREATE INDEX "patient_files_document_id_idx" ON "patient_files"("document_id");

-- Órdenes de las que ya no se espera lo que falta. Aparte, porque un documento emitido no se cambia
CREATE TABLE "study_order_closures" (
    "document_id" UUID NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "closed_by_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_order_closures_pkey" PRIMARY KEY ("document_id")
);
ALTER TABLE "study_order_closures" ADD CONSTRAINT "study_order_closures_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "clinical_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "study_order_closures" ADD CONSTRAINT "study_order_closures_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
