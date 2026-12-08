-- Roles nuevos: asistente clínico y contador (Postgres 12+ admite varios ADD VALUE en una migración).
ALTER TYPE "UserRole" ADD VALUE 'ASSISTANT';
ALTER TYPE "UserRole" ADD VALUE 'ACCOUNTANT';
