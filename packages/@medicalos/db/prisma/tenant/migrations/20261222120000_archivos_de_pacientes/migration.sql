-- Fotografía y archivos adjuntos del paciente. El contenido vive en el almacenamiento de archivos (S3).

ALTER TABLE "patients" ADD COLUMN "photo_key" VARCHAR(200);

CREATE TYPE "PatientFileCategory" AS ENUM ('STUDY', 'CLINICAL', 'CONSENT', 'IDENTIFICATION', 'INSURANCE', 'OTHER');

CREATE TABLE "patient_files" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "category" "PatientFileCategory" NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "content_type" VARCHAR(50) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" VARCHAR(200) NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(3),
    "removed_by_id" UUID,

    CONSTRAINT "patient_files_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "patient_files_size_check" CHECK ("size_bytes" > 0)
);
CREATE UNIQUE INDEX "patient_files_storage_key_key" ON "patient_files"("storage_key");
CREATE INDEX "patient_files_patient_id_created_at_idx" ON "patient_files"("patient_id", "created_at");
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patient_files" ADD CONSTRAINT "patient_files_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
