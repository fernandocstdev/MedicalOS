-- Hasta qué día está pagada una clínica que paga por fuera (transferencia, efectivo…)
ALTER TABLE "tenants" ADD COLUMN     "paid_until" DATE;
