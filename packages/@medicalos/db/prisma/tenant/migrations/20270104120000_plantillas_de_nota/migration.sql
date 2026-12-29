-- Textos que un profesional reutiliza al escribir sus notas. Son suyos: nadie más los ve.
CREATE TABLE "note_templates" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "current_illness" VARCHAR(5000),
    "physical_exam" VARCHAR(5000),
    "plan" VARCHAR(5000),
    "prognosis" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "note_templates_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "note_templates_content_check" CHECK (num_nonnulls("current_illness", "physical_exam", "plan", "prognosis") > 0)
);
CREATE INDEX "note_templates_provider_id_idx" ON "note_templates"("provider_id");
CREATE UNIQUE INDEX "note_templates_provider_name_key" ON "note_templates"("provider_id", lower("name"));
ALTER TABLE "note_templates" ADD CONSTRAINT "note_templates_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
