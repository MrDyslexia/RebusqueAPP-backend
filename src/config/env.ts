import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5002),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().url(),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
  // Origenes permitidos para CORS (separados por coma). El backend es
  // consumido directamente desde el navegador (web-nextjs, landing publica).
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default(
      "http://localhost:3006,http://127.0.0.1:3006,https://platform.elrebusque.cl,https://elrebusque.cl,https://www.elrebusque.cl"
    )
    .transform((v) => v.split(",").map((o) => o.trim()).filter(Boolean)),

  // Correo saliente (recuperacion de contraseña). `log` no envia nada: solo
  // deja traza en consola (desarrollo). `gmail` usa una cuenta de servicio de
  // Google Workspace con delegacion de dominio (scope gmail.send) para enviar
  // en nombre de MAIL_SENDER.
  MAIL_PROVIDER: z.enum(["log", "gmail"]).default("log"),
  GMAIL_SERVICE_ACCOUNT_FILE: z.string().optional(),
  MAIL_SENDER: z.string().email().optional(),
  MAIL_FROM_NAME: z.string().default("El Rebusque"),
  // URL de la pantalla web que recibe ?token=... (la construye web-nextjs).
  PASSWORD_RESET_URL_BASE: z.string().url().default("https://platform.elrebusque.cl/restablecer-password"),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(60),
}).superRefine((value, ctx) => {
  if (value.MAIL_PROVIDER === "gmail") {
    if (!value.GMAIL_SERVICE_ACCOUNT_FILE) {
      ctx.addIssue({ code: "custom", path: ["GMAIL_SERVICE_ACCOUNT_FILE"], message: "Requerido con MAIL_PROVIDER=gmail" });
    }
    if (!value.MAIL_SENDER) {
      ctx.addIssue({ code: "custom", path: ["MAIL_SENDER"], message: "Requerido con MAIL_PROVIDER=gmail" });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Variables de entorno invalidas:");
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
