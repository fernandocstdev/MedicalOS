-- CreateEnum
CREATE TYPE "ArcoRequestType" AS ENUM ('ACCESS', 'RECTIFICATION', 'CANCELLATION', 'OPPOSITION', 'CONSENT_REVOCATION');

-- CreateEnum
CREATE TYPE "ArcoRequestStatus" AS ENUM ('PENDING', 'COMPLETED', 'DENIED');

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "reminders_opt_out_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "arco_requests" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "type" "ArcoRequestType" NOT NULL,
    "status" "ArcoRequestStatus" NOT NULL DEFAULT 'PENDING',
    "received_on" DATE NOT NULL,
    "due_on" DATE NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "response" VARCHAR(2000),
    "resolved_at" TIMESTAMPTZ(3),
    "created_by_id" UUID NOT NULL,
    "resolved_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "arco_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "arco_requests_status_due_on_idx" ON "arco_requests"("status", "due_on");

-- CreateIndex
CREATE INDEX "arco_requests_patient_id_idx" ON "arco_requests"("patient_id");

-- AddForeignKey
ALTER TABLE "arco_requests" ADD CONSTRAINT "arco_requests_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arco_requests" ADD CONSTRAINT "arco_requests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arco_requests" ADD CONSTRAINT "arco_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una solicitud resuelta (procedente o improcedente) siempre tiene fecha, quién la resolvió y
-- respuesta; una pendiente no tiene ninguna de las tres.
ALTER TABLE "arco_requests" ADD CONSTRAINT "arco_requests_resolution_check" CHECK (
  ("status" = 'PENDING') = ("resolved_at" IS NULL)
  AND ("resolved_at" IS NULL) = ("resolved_by_id" IS NULL)
  AND ("resolved_at" IS NULL) = ("response" IS NULL)
);

ALTER TABLE "arco_requests" ADD CONSTRAINT "arco_requests_due_check" CHECK ("due_on" >= "received_on");
