-- Reglas de la agenda que la base de datos garantiza aunque falle la validación de la API.
-- Prisma no modela CHECK constraints: viven solo en esta migración.

ALTER TABLE "providers"
  ADD CONSTRAINT "providers_default_duration_check" CHECK ("default_duration" BETWEEN 5 AND 240);

ALTER TABLE "schedules"
  ADD CONSTRAINT "schedules_day_of_week_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
  ADD CONSTRAINT "schedules_time_format_check" CHECK (
    "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  -- "HH:mm" con ceros a la izquierda: el orden de texto es el orden de la hora
  ADD CONSTRAINT "schedules_time_range_check" CHECK ("start_time" < "end_time");

ALTER TABLE "schedule_blocks"
  ADD CONSTRAINT "schedule_blocks_range_check" CHECK ("ends_at" > "starts_at");

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_range_check" CHECK ("ends_at" > "starts_at");
