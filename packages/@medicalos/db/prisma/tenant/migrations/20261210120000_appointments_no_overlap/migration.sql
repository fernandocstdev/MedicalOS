-- Un médico no puede tener dos citas activas que se empalmen, aunque dos personas agenden a la vez.
-- La API valida antes de guardar; esta restricción es la garantía final.
--
-- btree_gist permite combinar igualdad de uuid con traslape de rangos en un índice GiST.
-- Se instala una sola vez por base de datos, en `public`, para que la compartan todos los schemas
-- de clínica (la clase de operador por defecto se resuelve sin depender del search_path).
CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA public;

-- Prisma no modela exclusion constraints: vive solo en esta migración.
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist ("provider_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" <> 'CANCELLED');
