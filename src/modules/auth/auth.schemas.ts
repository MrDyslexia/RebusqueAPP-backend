import { z } from "zod";

export const loginBodySchema = z.object({
  rut: z.string().min(3),
  password: z.string().min(1).max(12, "La contraseña no puede superar 12 caracteres"),
  deviceIdentifier: z.string().min(1).optional(),
  fcmToken: z.string().optional(),
});

export type LoginBody = z.infer<typeof loginBodySchema>;

export const cambiarEmailPropioBodySchema = z.object({
  currentPassword: z.string().min(1).max(12, "La contraseña no puede superar 12 caracteres"),
  newEmail: z.string().email(),
});
export type CambiarEmailPropioBody = z.infer<typeof cambiarEmailPropioBodySchema>;

export const recuperarPasswordBodySchema = z.object({
  rut: z.string().min(3),
});
export type RecuperarPasswordBody = z.infer<typeof recuperarPasswordBodySchema>;

export const restablecerPasswordBodySchema = z.object({
  token: z.string().min(1).max(128),
  newPassword: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(12, "La contraseña no puede superar 12 caracteres"),
});
export type RestablecerPasswordBody = z.infer<typeof restablecerPasswordBodySchema>;

export const cambiarPasswordPropiaBodySchema = z.object({
  currentPassword: z.string().min(1).max(12, "La contraseña no puede superar 12 caracteres"),
  newPassword: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(12, "La contraseña no puede superar 12 caracteres"),
});
export type CambiarPasswordPropiaBody = z.infer<typeof cambiarPasswordPropiaBodySchema>;
