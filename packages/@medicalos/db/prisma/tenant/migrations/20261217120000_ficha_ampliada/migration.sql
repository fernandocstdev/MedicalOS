-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'COHABITING', 'DIVORCED', 'WIDOWED');

-- CreateEnum
CREATE TYPE "BloodType" AS ENUM ('A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG');

-- CreateEnum
CREATE TYPE "SubstanceUse" AS ENUM ('NEVER', 'FORMER', 'OCCASIONAL', 'CURRENT');

-- CreateEnum
CREATE TYPE "AllergyCategory" AS ENUM ('MEDICATION', 'FOOD', 'ENVIRONMENTAL', 'OTHER');

-- CreateEnum
CREATE TYPE "AllergySeverity" AS ENUM ('MILD', 'MODERATE', 'SEVERE');

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "address" VARCHAR(300),
ADD COLUMN     "emergency_contact_name" VARCHAR(200),
ADD COLUMN     "emergency_contact_phone" VARCHAR(20),
ADD COLUMN     "emergency_contact_relationship" VARCHAR(50),
ADD COLUMN     "marital_status" "MaritalStatus",
ADD COLUMN     "occupation" VARCHAR(100);

-- CreateTable
CREATE TABLE "patient_medical_history" (
    "patient_id" UUID NOT NULL,
    "blood_type" "BloodType",
    "no_known_allergies" BOOLEAN NOT NULL DEFAULT false,
    "no_current_medications" BOOLEAN NOT NULL DEFAULT false,
    "family_history" VARCHAR(2000),
    "chronic_conditions" VARCHAR(2000),
    "surgical_history" VARCHAR(2000),
    "other_pathological" VARCHAR(2000),
    "smoking" "SubstanceUse",
    "alcohol" "SubstanceUse",
    "non_pathological" VARCHAR(2000),
    "menarche_age" SMALLINT,
    "pregnancies" SMALLINT,
    "births" SMALLINT,
    "cesareans" SMALLINT,
    "abortions" SMALLINT,
    "gyneco_obstetric_notes" VARCHAR(2000),
    "notes" VARCHAR(2000),
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "patient_medical_history_pkey" PRIMARY KEY ("patient_id")
);

-- CreateTable
CREATE TABLE "patient_allergies" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "substance" VARCHAR(200) NOT NULL,
    "category" "AllergyCategory" NOT NULL,
    "reaction" VARCHAR(300),
    "severity" "AllergySeverity",
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_by_id" UUID,
    "removed_at" TIMESTAMPTZ(3),

    CONSTRAINT "patient_allergies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_medications" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "dosage" VARCHAR(200),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_by_id" UUID,
    "removed_at" TIMESTAMPTZ(3),

    CONSTRAINT "patient_medications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patient_allergies_patient_id_removed_at_idx" ON "patient_allergies"("patient_id", "removed_at");

-- CreateIndex
CREATE INDEX "patient_medications_patient_id_removed_at_idx" ON "patient_medications"("patient_id", "removed_at");

-- AddForeignKey
ALTER TABLE "patient_medical_history" ADD CONSTRAINT "patient_medical_history_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_medical_history" ADD CONSTRAINT "patient_medical_history_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_medications" ADD CONSTRAINT "patient_medications_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_medications" ADD CONSTRAINT "patient_medications_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_medications" ADD CONSTRAINT "patient_medications_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rangos de los datos gineco-obstétricos (Prisma no modela CHECK)
ALTER TABLE "patient_medical_history" ADD CONSTRAINT "patient_medical_history_menarche_age_check"
  CHECK ("menarche_age" IS NULL OR "menarche_age" BETWEEN 6 AND 25);
ALTER TABLE "patient_medical_history" ADD CONSTRAINT "patient_medical_history_obstetric_counts_check"
  CHECK (
    ("pregnancies" IS NULL OR "pregnancies" BETWEEN 0 AND 30) AND
    ("births"      IS NULL OR "births"      BETWEEN 0 AND 30) AND
    ("cesareans"   IS NULL OR "cesareans"   BETWEEN 0 AND 30) AND
    ("abortions"   IS NULL OR "abortions"   BETWEEN 0 AND 30)
  );

-- Quien quitó una alergia o un medicamento solo existe si se quitó (puede quedar vacío si se borra el usuario)
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_removed_check"
  CHECK ("removed_by_id" IS NULL OR "removed_at" IS NOT NULL);
ALTER TABLE "patient_medications" ADD CONSTRAINT "patient_medications_removed_check"
  CHECK ("removed_by_id" IS NULL OR "removed_at" IS NOT NULL);
