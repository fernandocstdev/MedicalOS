-- Una consulta en borrador se puede cancelar: deja de contar en el expediente, pero se conserva.
ALTER TYPE "EncounterStatus" ADD VALUE 'CANCELLED';

ALTER TABLE "encounters" ADD COLUMN "cancelled_at" TIMESTAMPTZ(3);

-- Como texto: un valor recién agregado al tipo no se puede usar en la misma transacción
ALTER TABLE "encounters" ADD CONSTRAINT "encounters_cancelled_check"
  CHECK (("status"::text = 'CANCELLED') = ("cancelled_at" IS NOT NULL));

-- Cancelada tampoco se modifica ni se borra, igual que firmada
CREATE OR REPLACE FUNCTION encounters_block_signed() RETURNS trigger AS $$
BEGIN
  IF OLD.signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'encounter_signed: una consulta firmada no se puede modificar';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'encounter_cancelled: una consulta cancelada no se puede modificar';
  END IF;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

-- Lo mismo para sus signos vitales, diagnósticos y formulario
CREATE OR REPLACE FUNCTION encounter_children_block_signed() RETURNS trigger AS $$
DECLARE
  target UUID;
  closed TIMESTAMPTZ;
BEGIN
  FOREACH target IN ARRAY CASE TG_OP
    WHEN 'INSERT' THEN ARRAY[NEW.encounter_id]
    WHEN 'DELETE' THEN ARRAY[OLD.encounter_id]
    ELSE ARRAY[OLD.encounter_id, NEW.encounter_id] END
  LOOP
    EXECUTE format('SELECT COALESCE(signed_at, cancelled_at) FROM %I.encounters WHERE id = $1 FOR SHARE', TG_TABLE_SCHEMA) INTO closed USING target;
    IF closed IS NOT NULL THEN
      RAISE EXCEPTION 'encounter_closed: una consulta firmada o cancelada no se puede modificar';
    END IF;
  END LOOP;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;
