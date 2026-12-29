-- La bitácora se consulta de la más reciente a la más antigua, también sin filtrar por persona
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
