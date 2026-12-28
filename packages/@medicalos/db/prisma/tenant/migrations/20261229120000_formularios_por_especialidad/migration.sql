-- Formularios por especialidad (ADR 0007). Las plantillas de fábrica las copia la API la primera vez que se usan.

CREATE TABLE "form_templates" (
    "id" UUID NOT NULL,
    "specialty_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "form_template_versions" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "base_version" INTEGER,
    "definition" JSONB NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_template_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "form_responses" (
    "id" UUID NOT NULL,
    "encounter_id" UUID NOT NULL,
    "form_version_id" UUID NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "form_responses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "form_templates_specialty_id_name_key" ON "form_templates"("specialty_id", "name");
CREATE UNIQUE INDEX "form_template_versions_template_id_version_key" ON "form_template_versions"("template_id", "version");
CREATE UNIQUE INDEX "form_responses_encounter_id_key" ON "form_responses"("encounter_id");
CREATE INDEX "form_responses_form_version_id_idx" ON "form_responses"("form_version_id");

ALTER TABLE "form_templates" ADD CONSTRAINT "form_templates_specialty_id_fkey" FOREIGN KEY ("specialty_id") REFERENCES "specialties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "form_template_versions" ADD CONSTRAINT "form_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "form_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_encounter_id_fkey" FOREIGN KEY ("encounter_id") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_form_version_id_fkey" FOREIGN KEY ("form_version_id") REFERENCES "form_template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_data_check" CHECK (jsonb_typeof("data") = 'object');

-- Una versión publicada no cambia ni se borra: las consultas anteriores se leen con ella
CREATE FUNCTION form_versions_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'form_template_versions es append-only: % no permitido', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER form_template_versions_append_only
  BEFORE UPDATE OR DELETE ON "form_template_versions"
  FOR EACH ROW EXECUTE FUNCTION form_versions_block_change();

-- La respuesta se congela al firmar la consulta, como sus signos vitales y diagnósticos
CREATE TRIGGER form_responses_signed_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON "form_responses"
  FOR EACH ROW EXECUTE FUNCTION encounter_children_block_signed();
