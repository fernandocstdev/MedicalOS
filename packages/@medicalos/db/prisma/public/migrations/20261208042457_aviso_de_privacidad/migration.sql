-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "legal_name" VARCHAR(200),
ADD COLUMN     "privacy_address" VARCHAR(500),
ADD COLUMN     "privacy_email" VARCHAR(320),
ADD COLUMN     "privacy_notice_updated_at" TIMESTAMPTZ(3),
ADD COLUMN     "privacy_phone" VARCHAR(20);
