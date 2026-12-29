-- Un presupuesto aceptado se cobra en una sola cuenta vigente; si se cancela, se puede volver a cobrar.
ALTER TABLE "charges" ADD COLUMN "quote_id" UUID;
ALTER TABLE "charges" ADD CONSTRAINT "charges_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "charges_quote_id_idx" ON "charges"("quote_id");
CREATE UNIQUE INDEX "charges_quote_active_key" ON "charges"("quote_id") WHERE "cancelled_at" IS NULL;
