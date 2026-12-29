-- Presupuestos: lo que costaría un tratamiento, entregado al paciente con folio y vigencia.
CREATE TYPE "QuoteResponse" AS ENUM ('ACCEPTED', 'REJECTED');

CREATE TABLE "quotes" (
    "id" UUID NOT NULL,
    "folio" SERIAL NOT NULL,
    "patient_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "letterhead" JSONB NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "discount_reason" VARCHAR(300),
    "total" DECIMAL(10,2) NOT NULL,
    "notes" VARCHAR(1000),
    "valid_until" DATE NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "response" "QuoteResponse",
    "responded_at" TIMESTAMPTZ(3),
    "responded_by_id" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" VARCHAR(300),

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "quotes_total_check" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "total" >= 0 AND "total" = "subtotal" - "discount"),
    CONSTRAINT "quotes_discount_check" CHECK ("discount" = 0 OR "discount_reason" IS NOT NULL),
    CONSTRAINT "quotes_response_check" CHECK (num_nonnulls("response", "responded_at", "responded_by_id") IN (0, 3)),
    CONSTRAINT "quotes_cancel_check" CHECK (num_nonnulls("cancelled_at", "cancelled_by_id", "cancel_reason") IN (0, 3))
);
CREATE UNIQUE INDEX "quotes_folio_key" ON "quotes"("folio");
CREATE INDEX "quotes_patient_id_created_at_idx" ON "quotes"("patient_id", "created_at");

CREATE TABLE "quote_items" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "service_id" UUID,
    "description" VARCHAR(200) NOT NULL,
    "detail" VARCHAR(300),
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "quote_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "quote_items_check" CHECK ("quantity" BETWEEN 1 AND 100 AND "unit_price" >= 0)
);
CREATE UNIQUE INDEX "quote_items_quote_id_position_key" ON "quote_items"("quote_id", "position");

-- Tratamientos del odontograma que cubre cada concepto
CREATE TABLE "quote_item_entries" (
    "quote_item_id" UUID NOT NULL,
    "dental_entry_id" UUID NOT NULL,

    CONSTRAINT "quote_item_entries_pkey" PRIMARY KEY ("quote_item_id", "dental_entry_id")
);
CREATE INDEX "quote_item_entries_dental_entry_id_idx" ON "quote_item_entries"("dental_entry_id");

ALTER TABLE "quotes" ADD CONSTRAINT "quotes_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_responded_by_id_fkey" FOREIGN KEY ("responded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_item_entries" ADD CONSTRAINT "quote_item_entries_quote_item_id_fkey" FOREIGN KEY ("quote_item_id") REFERENCES "quote_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Un tratamiento se puede deshacer antes de firmar la consulta; el presupuesto conserva su texto
ALTER TABLE "quote_item_entries" ADD CONSTRAINT "quote_item_entries_dental_entry_id_fkey" FOREIGN KEY ("dental_entry_id") REFERENCES "dental_chart_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Lo entregado no se edita ni se borra: solo se responde o se cancela
CREATE FUNCTION quotes_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'quote_immutable: un presupuesto no se borra';
  END IF;
  IF OLD.cancelled_at IS NOT NULL
     OR (to_jsonb(NEW) - '{response,responded_at,responded_by_id,cancelled_at,cancelled_by_id,cancel_reason}'::text[])
     <> (to_jsonb(OLD) - '{response,responded_at,responded_by_id,cancelled_at,cancelled_by_id,cancel_reason}'::text[]) THEN
    RAISE EXCEPTION 'quote_immutable: un presupuesto entregado no se edita';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER quotes_guard BEFORE UPDATE OR DELETE ON "quotes" FOR EACH ROW EXECUTE FUNCTION quotes_guard();
CREATE FUNCTION quote_items_guard() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'quote_immutable: un presupuesto entregado no se edita';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER quote_items_guard BEFORE UPDATE OR DELETE ON "quote_items" FOR EACH ROW EXECUTE FUNCTION quote_items_guard();
