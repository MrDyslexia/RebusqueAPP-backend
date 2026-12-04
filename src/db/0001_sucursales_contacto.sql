-- Teléfono y horario de atención de las sucursales (opcionales, nullable).
ALTER TABLE "sucursales" ADD COLUMN IF NOT EXISTS "telefono" varchar(30);--> statement-breakpoint
ALTER TABLE "sucursales" ADD COLUMN IF NOT EXISTS "horario_atencion" text;
