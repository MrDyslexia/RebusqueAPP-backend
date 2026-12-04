import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  usuarios,
  dispositivos,
  dispositivosHistorial,
  sesiones,
  notificacionesLog,
  passwordResetTokens,
} from "../../db/schema.js";
import { normalizeRut } from "../../lib/rut.js";
import { hashPassword, verifyPassword, generateOpaqueToken, hashToken } from "../../lib/security.js";
import { Errors, AppError } from "../../lib/errors.js";
import { env } from "../../config/env.js";
import { mailer } from "../../lib/mailer/index.js";
import { buildPasswordResetEmail } from "./recuperacion.email.js";
import type { AuthUser } from "../../plugins/auth.js";
import type { LoginBody } from "./auth.schemas.js";

const ROLES_CON_DISPOSITIVO = ["conductor", "ejecutivo", "administrador"] as const;

export async function login(input: LoginBody) {
  let rut: string;
  try {
    rut = normalizeRut(input.rut);
  } catch {
    throw Errors.invalidRut(input.rut);
  }

  const [usuario] = await db.select().from(usuarios).where(eq(usuarios.rut, rut)).limit(1);
  if (!usuario) throw Errors.invalidCredentials();

  if (usuario.rol === "cliente") throw Errors.clientLoginUnavailable();
  if (!usuario.activo) throw Errors.inactiveAccount();

  const passwordOk = await verifyPassword(input.password, usuario.passwordHash);
  if (!passwordOk) throw Errors.invalidCredentials();

  const requiereDispositivo = (ROLES_CON_DISPOSITIVO as readonly string[]).includes(usuario.rol);
  let dispositivoId: number | null = null;

  if (requiereDispositivo) {
    if (!input.deviceIdentifier) {
      throw new AppError(400, "device_identifier_required", "deviceIdentifier es obligatorio para este rol");
    }
    dispositivoId = await upsertDispositivo(usuario.id, input.deviceIdentifier, input.fcmToken);
  }

  // Un solo dispositivo/sesion activa a la vez: se revoca cualquier sesion
  // previa sin expirar del usuario antes de emitir la nueva.
  await db
    .update(sesiones)
    .set({ revokedAt: new Date().toISOString() })
    .where(and(eq(sesiones.usuarioId, usuario.id), isNull(sesiones.revokedAt)));

  const { raw, hash } = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  const [sesion] = await db
    .insert(sesiones)
    .values({
      usuarioId: usuario.id,
      // dispositivoId es NOT NULL en el esquema; para roles sin dispositivo
      // (no debería ocurrir, cliente ya fue rechazado arriba) esto fallaria
      // explicitamente en vez de crear una sesion inconsistente.
      dispositivoId: dispositivoId!,
      token: hash,
      expiresAt,
    })
    .returning({ id: sesiones.id });

  return {
    token: raw,
    expiresAt,
    user: {
      id: usuario.id,
      rut: usuario.rut,
      email: usuario.email,
      rol: usuario.rol,
    },
    sesionId: sesion!.id,
  };
}

async function upsertDispositivo(
  usuarioId: number,
  deviceIdentifier: string,
  fcmToken?: string
): Promise<number> {
  const [existente] = await db
    .select()
    .from(dispositivos)
    .where(eq(dispositivos.usuarioId, usuarioId))
    .limit(1);

  if (!existente) {
    const [nuevo] = await db
      .insert(dispositivos)
      .values({ usuarioId, deviceIdentifier, fcmToken: fcmToken ?? null })
      .returning({ id: dispositivos.id });
    return nuevo!.id;
  }

  if (existente.deviceIdentifier !== deviceIdentifier) {
    await db.insert(dispositivosHistorial).values({
      usuarioId,
      deviceIdentifierAnterior: existente.deviceIdentifier,
      deviceIdentifierNuevo: deviceIdentifier,
    });

    await notificarAdministradoresCambioDispositivo(usuarioId);
  }

  await db
    .update(dispositivos)
    .set({
      deviceIdentifier,
      fcmToken: fcmToken ?? existente.fcmToken,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(dispositivos.id, existente.id));

  return existente.id;
}

// Post-MVP: el envio real (correo/push) lo hace un worker de notificaciones
// que aun no existe. Por ahora solo se deja el registro en notificaciones_log
// para que ese worker lo procese cuando se implemente.
async function notificarAdministradoresCambioDispositivo(usuarioReemplazadoId: number) {
  const admins = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(and(eq(usuarios.rol, "administrador"), eq(usuarios.activo, true)));

  if (admins.length === 0) return;

  await db.insert(notificacionesLog).values(
    admins.map((admin) => ({
      usuarioId: admin.id,
      canal: "correo" as const,
      evento: `dispositivo_reemplazado:usuario_${usuarioReemplazadoId}`,
    }))
  );
}

export async function logout(sesionId: number) {
  await db
    .update(sesiones)
    .set({ revokedAt: new Date().toISOString() })
    .where(eq(sesiones.id, sesionId));
}

// "el usuario puede cambiar su propio correo cuando quiera, siempre que
// recuerde su contraseña actual" (backend.md). No requiere email de
// confirmacion: el efecto es inmediato.
export async function cambiarEmailPropio(actor: AuthUser, currentPassword: string, newEmail: string) {
  const [usuario] = await db.select().from(usuarios).where(eq(usuarios.id, actor.id)).limit(1);
  if (!usuario) throw Errors.notFound("Usuario");

  const passwordOk = await verifyPassword(currentPassword, usuario.passwordHash);
  if (!passwordOk) throw Errors.wrongPassword();

  const [enUso] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(and(eq(usuarios.email, newEmail), ne(usuarios.id, actor.id)))
    .limit(1);
  if (enUso) throw Errors.emailEnUso();

  await db
    .update(usuarios)
    .set({ email: newEmail, updatedAt: new Date().toISOString() })
    .where(eq(usuarios.id, actor.id));

  return { id: usuario.id, email: newEmail };
}

// Cambio de contraseña estando logueado: exige la actual. Conserva la sesion
// desde la que se hace el cambio y revoca las demas; ademas invalida cualquier
// enlace de recuperacion pendiente (si alguien lo habia pedido, ya no sirve).
export async function cambiarPasswordPropia(actor: AuthUser, currentPassword: string, newPassword: string) {
  const [usuario] = await db.select().from(usuarios).where(eq(usuarios.id, actor.id)).limit(1);
  if (!usuario) throw Errors.notFound("Usuario");

  const passwordOk = await verifyPassword(currentPassword, usuario.passwordHash);
  if (!passwordOk) throw Errors.wrongPassword();
  if (currentPassword === newPassword) throw Errors.passwordIgual();

  const passwordHash = await hashPassword(newPassword);
  const ahora = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.update(usuarios).set({ passwordHash, updatedAt: ahora }).where(eq(usuarios.id, actor.id));
    await tx
      .update(sesiones)
      .set({ revokedAt: ahora })
      .where(and(eq(sesiones.usuarioId, actor.id), isNull(sesiones.revokedAt), ne(sesiones.id, actor.sesionId)));
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: ahora })
      .where(and(eq(passwordResetTokens.usuarioId, actor.id), isNull(passwordResetTokens.usedAt)));
  });
}

// --- Recuperacion de contraseña por correo -------------------------------
//
// Se identifica por RUT (es el identificador de login) y el correo va al email
// registrado. Nunca se revela si la cuenta existe: el endpoint responde igual
// en todos los casos y los motivos de descarte solo quedan en el log.

const RESET_MIN_INTERVAL_MS = 60_000;
// Base para la clave del lock consultivo (evita colisionar con otros usos futuros).
const RESET_LOCK_BASE = 7_300_000_000_000;
const PLACEHOLDER_EMAIL = /^sin-correo\+/;

interface ResetLogger {
  error: (obj: unknown, msg?: string) => void;
}

// Devuelve de inmediato y hace TODO el trabajo (busqueda, token, correo) en
// segundo plano: asi el tiempo de respuesta es identico exista o no la cuenta.
export function solicitarRecuperacionPassword(rutInput: string, log: ResetLogger): void {
  void procesarSolicitudRecuperacion(rutInput, log).catch((error) => {
    log.error({ err: error }, "Fallo el procesamiento de la recuperación de contraseña");
  });
}

async function procesarSolicitudRecuperacion(rutInput: string, log: ResetLogger): Promise<void> {
  let rut: string;
  try {
    rut = normalizeRut(rutInput);
  } catch {
    return;
  }

  const [usuario] = await db.select().from(usuarios).where(eq(usuarios.rut, rut)).limit(1);
  if (!usuario || !usuario.activo || usuario.rol === "cliente" || PLACEHOLDER_EMAIL.test(usuario.email)) return;

  const { raw, hash } = generateOpaqueToken();
  const ahora = new Date();
  const expiresAt = new Date(ahora.getTime() + env.PASSWORD_RESET_TTL_MINUTES * 60_000).toISOString();

  const emitido = await db.transaction(async (tx) => {
    // Lock consultivo por usuario: serializa solicitudes concurrentes para que
    // el limite de 1 correo por minuto sea atomico (check-then-insert sin esto
    // deja pasar rafagas simultaneas).
    await tx.execute(sql`select pg_advisory_xact_lock(${RESET_LOCK_BASE + usuario.id}::bigint)`);

    // Anti-spam hacia la bandeja de la victima.
    const [ultimo] = await tx
      .select({ createdAt: passwordResetTokens.createdAt })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.usuarioId, usuario.id))
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1);
    if (ultimo && Date.now() - new Date(ultimo.createdAt).getTime() < RESET_MIN_INTERVAL_MS) return false;

    // Solo el ultimo enlace pedido es valido: se invalidan los anteriores.
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: ahora.toISOString() })
      .where(and(eq(passwordResetTokens.usuarioId, usuario.id), isNull(passwordResetTokens.usedAt)));
    await tx.insert(passwordResetTokens).values({ usuarioId: usuario.id, token: hash, expiresAt });
    return true;
  });
  if (!emitido) return;

  let exitoso = false;
  try {
    const mensaje = await buildPasswordResetEmail({
      to: usuario.email,
      nombre: usuario.primerNombre,
      resetUrl: `${env.PASSWORD_RESET_URL_BASE}?token=${raw}`,
      ttlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
    });
    await mailer.send(mensaje);
    exitoso = true;
  } catch (error) {
    log.error({ err: error, usuarioId: usuario.id }, "No se pudo enviar el correo de recuperación");
  }
  try {
    await db.insert(notificacionesLog).values({
      usuarioId: usuario.id,
      canal: "correo",
      evento: "recuperacion_password",
      enviadoAt: exitoso ? new Date().toISOString() : null,
      exitoso,
    });
  } catch (error) {
    log.error({ err: error, usuarioId: usuario.id }, "No se pudo registrar la notificación de recuperación");
  }
}

export async function restablecerPassword(token: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  const tokenHash = hashToken(token);
  const ahora = new Date().toISOString();

  await db.transaction(async (tx) => {
    // El UPDATE ... RETURNING consume el token de forma atomica: dos
    // solicitudes simultaneas con el mismo enlace no pueden ganar ambas.
    const [consumido] = await tx
      .update(passwordResetTokens)
      .set({ usedAt: ahora })
      .where(
        and(
          eq(passwordResetTokens.token, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, ahora)
        )
      )
      .returning({ usuarioId: passwordResetTokens.usuarioId });
    if (!consumido) throw Errors.invalidResetToken();

    const [actualizado] = await tx
      .update(usuarios)
      .set({ passwordHash, updatedAt: ahora })
      .where(and(eq(usuarios.id, consumido.usuarioId), eq(usuarios.activo, true)))
      .returning({ id: usuarios.id });
    // Cuenta desactivada despues de pedir el enlace: se deshace todo.
    if (!actualizado) throw Errors.invalidResetToken();

    await tx
      .update(sesiones)
      .set({ revokedAt: ahora })
      .where(and(eq(sesiones.usuarioId, consumido.usuarioId), isNull(sesiones.revokedAt)));
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: ahora })
      .where(and(eq(passwordResetTokens.usuarioId, consumido.usuarioId), isNull(passwordResetTokens.usedAt)));
  });
}
