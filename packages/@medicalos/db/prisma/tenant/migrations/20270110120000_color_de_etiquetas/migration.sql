-- Color de las etiquetas de paciente; las que ya existen quedan en gris, como se veían
CREATE TYPE "PatientTagColor" AS ENUM ('GRAY', 'BLUE', 'TEAL', 'GREEN', 'YELLOW', 'ORANGE', 'RED', 'PINK', 'PURPLE');

ALTER TABLE "patient_tags" ADD COLUMN "color" "PatientTagColor" NOT NULL DEFAULT 'GRAY';
