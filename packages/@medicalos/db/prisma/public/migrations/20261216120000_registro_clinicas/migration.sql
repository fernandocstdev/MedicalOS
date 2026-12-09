-- Registro de clínicas por autoservicio: quién la creó (para limitar cuántas crea cada cuenta)
ALTER TABLE "tenants" ADD COLUMN     "created_by_clerk_user_id" TEXT;

-- CreateIndex
CREATE INDEX "tenants_created_by_clerk_user_id_idx" ON "tenants"("created_by_clerk_user_id");
