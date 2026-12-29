-- Consentimiento informado: un documento emitido más, con el archivo firmado que se le liga después

ALTER TYPE "DocumentType" ADD VALUE 'CONSENT';

-- Textos de la clínica. Al emitir se copian: cambiarlos o borrarlos no toca lo emitido.
CREATE TABLE "consent_templates" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "procedure" VARCHAR(2000) NOT NULL,
    "risks" VARCHAR(5000) NOT NULL,
    "benefits" VARCHAR(3000) NOT NULL,
    "alternatives" VARCHAR(3000),
    "authorization" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consent_templates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "consent_templates_title_lower_key" ON "consent_templates"(lower("title"));

ALTER TABLE "patient_files" ADD COLUMN "document_id" UUID;
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "clinical_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_document_check"
  CHECK ("document_id" IS NULL OR ("encounter_id" IS NOT NULL AND "category" = 'CONSENT'));
-- Un solo archivo firmado vigente por documento
CREATE UNIQUE INDEX "patient_files_signed_document_key" ON "patient_files"("document_id") WHERE "removed_at" IS NULL;
