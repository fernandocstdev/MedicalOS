-- Columna de búsqueda sin acentos (la API la mantiene al crear/editar)
ALTER TABLE "patients" ADD COLUMN "search_name" VARCHAR(201) NOT NULL DEFAULT '';

-- Rellenar pacientes existentes con la misma normalización que la API
UPDATE "patients"
SET "search_name" = translate(
  lower("first_name" || ' ' || "last_name"),
  'áàäâãéèëêíìïîóòöôõúùüûñç',
  'aaaaaeeeeiiiiooooouuuunc'
);

CREATE INDEX "patients_search_name_idx" ON "patients"("search_name");
