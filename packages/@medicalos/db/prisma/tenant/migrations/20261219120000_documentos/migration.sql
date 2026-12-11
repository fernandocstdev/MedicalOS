-- Documentos clínicos emitidos desde una consulta (recetas, órdenes, certificados)

CREATE TYPE "DocumentType" AS ENUM ('PRESCRIPTION', 'STUDY_ORDER', 'INSTRUCTIONS', 'CERTIFICATE', 'REST_NOTE', 'ATTENDANCE');

ALTER TABLE "providers" ADD COLUMN "degree_institution" VARCHAR(150);

CREATE TABLE "clinical_documents" (
    "id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "type" "DocumentType" NOT NULL,
    "folio" SERIAL NOT NULL,
    "content" JSONB NOT NULL,
    "letterhead" JSONB NOT NULL,
    "issued_by_id" UUID NOT NULL,
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" VARCHAR(300),

    CONSTRAINT "clinical_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "clinical_documents_json_check" CHECK (jsonb_typeof("content") = 'object' AND jsonb_typeof("letterhead") = 'object'),
    CONSTRAINT "clinical_documents_cancel_check" CHECK (
        num_nonnulls("cancelled_at", "cancelled_by_id", "cancel_reason") IN (0, 3)
    )
);

CREATE UNIQUE INDEX "clinical_documents_folio_key" ON "clinical_documents"("folio");
CREATE INDEX "clinical_documents_encounter_id_issued_at_idx" ON "clinical_documents"("encounter_id", "issued_at");

ALTER TABLE "clinical_documents" ADD CONSTRAINT "clinical_documents_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "clinical_documents" ADD CONSTRAINT "clinical_documents_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "clinical_documents" ADD CONSTRAINT "clinical_documents_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Un documento emitido no se cambia ni se borra: solo se cancela, una vez
CREATE FUNCTION clinical_documents_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.cancelled_at IS NULL AND NEW.cancelled_at IS NOT NULL
     AND to_jsonb(NEW) - ARRAY['cancelled_at', 'cancelled_by_id', 'cancel_reason']
       = to_jsonb(OLD) - ARRAY['cancelled_at', 'cancelled_by_id', 'cancel_reason'] THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'document_immutable: un documento emitido solo se puede cancelar';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER clinical_documents_immutable
  BEFORE UPDATE OR DELETE ON "clinical_documents"
  FOR EACH ROW EXECUTE FUNCTION clinical_documents_guard();
