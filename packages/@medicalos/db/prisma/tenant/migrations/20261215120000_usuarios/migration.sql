-- Rol Enfermería
ALTER TYPE "UserRole" ADD VALUE 'NURSE';

-- Usuarios invitados: sin cuenta de Clerk hasta que aceptan la invitación
ALTER TABLE "users" ALTER COLUMN "clerk_id" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN     "clerk_invitation_id" TEXT,
ADD COLUMN     "invited_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "users_clerk_invitation_id_key" ON "users"("clerk_invitation_id");

-- Los correos se comparan en minúsculas al ligar la cuenta de Clerk
UPDATE "users" SET "email" = lower("email") WHERE "email" <> lower("email");
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));
