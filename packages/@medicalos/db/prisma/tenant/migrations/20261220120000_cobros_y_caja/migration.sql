-- Cobros y caja. `payments` no tenía pantallas: se rehace. Si alguna clínica tuviera pagos, se detiene
-- en lugar de perderlos.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "payments") THEN
    RAISE EXCEPTION 'payments tiene registros: migrarlos a mano antes de continuar';
  END IF;
END $$;
DROP TABLE "payments";
DROP TYPE "PaymentStatus";

CREATE TYPE "CashMovementKind" AS ENUM ('IN', 'OUT');

CREATE TABLE "cash_sessions" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "opening_amount" DECIMAL(10,2) NOT NULL,
    "opened_by_id" UUID NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expected_amount" DECIMAL(10,2),
    "counted_amount" DECIMAL(10,2),
    "closing_notes" VARCHAR(300),
    "closed_by_id" UUID,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "cash_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cash_sessions_amounts_check" CHECK ("opening_amount" >= 0 AND "counted_amount" >= 0),
    CONSTRAINT "cash_sessions_closing_check" CHECK (num_nonnulls("expected_amount", "counted_amount", "closed_by_id", "closed_at") IN (0, 4))
);
CREATE INDEX "cash_sessions_branch_id_opened_at_idx" ON "cash_sessions"("branch_id", "opened_at");
CREATE UNIQUE INDEX "cash_sessions_open_key" ON "cash_sessions"("branch_id") WHERE "closed_at" IS NULL;

CREATE TABLE "cash_movements" (
    "id" UUID NOT NULL,
    "cash_session_id" UUID NOT NULL,
    "kind" "CashMovementKind" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "concept" VARCHAR(200) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_movements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cash_movements_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "cash_movements_cash_session_id_idx" ON "cash_movements"("cash_session_id");

CREATE TABLE "charges" (
    "id" UUID NOT NULL,
    "folio" SERIAL NOT NULL,
    "patient_id" UUID NOT NULL,
    "appointment_id" UUID,
    "branch_id" UUID NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "discount_reason" VARCHAR(300),
    "total" DECIMAL(10,2) NOT NULL,
    "paid" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" VARCHAR(300),

    CONSTRAINT "charges_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "charges_total_check" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "total" >= 0 AND "total" = "subtotal" - "discount"),
    CONSTRAINT "charges_discount_check" CHECK ("discount" = 0 OR "discount_reason" IS NOT NULL),
    CONSTRAINT "charges_paid_check" CHECK ("paid" >= 0 AND "paid" <= "total"),
    CONSTRAINT "charges_cancel_check" CHECK (
        num_nonnulls("cancelled_at", "cancelled_by_id", "cancel_reason") IN (0, 3) AND ("cancelled_at" IS NULL OR "paid" = 0)
    )
);
CREATE UNIQUE INDEX "charges_folio_key" ON "charges"("folio");
CREATE INDEX "charges_patient_id_created_at_idx" ON "charges"("patient_id", "created_at");
CREATE INDEX "charges_appointment_id_idx" ON "charges"("appointment_id");
CREATE INDEX "charges_created_at_idx" ON "charges"("created_at");
CREATE UNIQUE INDEX "charges_appointment_active_key" ON "charges"("appointment_id") WHERE "cancelled_at" IS NULL;
CREATE INDEX "charges_pending_idx" ON "charges"("created_at") WHERE "cancelled_at" IS NULL AND "paid" < "total";

CREATE TABLE "charge_items" (
    "id" UUID NOT NULL,
    "charge_id" UUID NOT NULL,
    "service_id" UUID,
    "description" VARCHAR(200) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "charge_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "charge_items_check" CHECK ("quantity" BETWEEN 1 AND 100 AND "unit_price" >= 0)
);
CREATE UNIQUE INDEX "charge_items_charge_id_position_key" ON "charge_items"("charge_id", "position");

CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "folio" SERIAL NOT NULL,
    "charge_id" UUID NOT NULL,
    "refund_of_id" UUID,
    "amount" DECIMAL(10,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "notes" VARCHAR(300),
    "cash_session_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "payments_cash_check" CHECK ("method" <> 'CASH' OR "cash_session_id" IS NOT NULL),
    CONSTRAINT "payments_refund_check" CHECK ("refund_of_id" IS NULL OR "notes" IS NOT NULL)
);
CREATE UNIQUE INDEX "payments_folio_key" ON "payments"("folio");
CREATE INDEX "payments_charge_id_idx" ON "payments"("charge_id");
CREATE INDEX "payments_cash_session_id_idx" ON "payments"("cash_session_id");
CREATE INDEX "payments_created_at_idx" ON "payments"("created_at");

ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_cash_session_id_fkey" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charges" ADD CONSTRAINT "charges_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charges" ADD CONSTRAINT "charges_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charges" ADD CONSTRAINT "charges_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charges" ADD CONSTRAINT "charges_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charges" ADD CONSTRAINT "charges_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charge_items" ADD CONSTRAINT "charge_items_charge_id_fkey" FOREIGN KEY ("charge_id") REFERENCES "charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "charge_items" ADD CONSTRAINT "charge_items_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_charge_id_fkey" FOREIGN KEY ("charge_id") REFERENCES "charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_id_fkey" FOREIGN KEY ("refund_of_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_cash_session_id_fkey" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- El dinero no se edita ni se borra: se corrige con un reembolso, un descuento o una cancelación
CREATE FUNCTION billing_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'billing_immutable: % no permitido en %', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payments_append_only BEFORE UPDATE OR DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER charge_items_append_only BEFORE UPDATE OR DELETE ON "charge_items"
  FOR EACH ROW EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER cash_movements_append_only BEFORE UPDATE OR DELETE ON "cash_movements"
  FOR EACH ROW EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER charges_no_delete BEFORE DELETE ON "charges"
  FOR EACH ROW EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER charges_cancelled_immutable BEFORE UPDATE ON "charges"
  FOR EACH ROW WHEN (OLD.cancelled_at IS NOT NULL) EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER cash_sessions_no_delete BEFORE DELETE ON "cash_sessions"
  FOR EACH ROW EXECUTE FUNCTION billing_append_only();
CREATE TRIGGER cash_sessions_closed_immutable BEFORE UPDATE ON "cash_sessions"
  FOR EACH ROW WHEN (OLD.closed_at IS NOT NULL) EXECUTE FUNCTION billing_append_only();
