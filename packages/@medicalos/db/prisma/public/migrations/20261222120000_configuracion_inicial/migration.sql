-- Configuración inicial: asistente al registrar la clínica y lista "Primeros pasos"
ALTER TABLE "tenants" ADD COLUMN     "onboarding_completed_at" TIMESTAMPTZ(3),
ADD COLUMN     "setup_list_hidden_at" TIMESTAMPTZ(3);

-- Las clínicas que ya operan no pasan por el asistente
UPDATE "tenants" SET "onboarding_completed_at" = CURRENT_TIMESTAMP;
