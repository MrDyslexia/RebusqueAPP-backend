import { z } from "zod";

export const crearSucursalBodySchema = z.object({
  nombre: z.string().min(1).max(150),
  direccion: z.string().min(1),
  // Opcionales: telefono en formato libre legible (ej. "+56 9 8695 8947"), horario como texto.
  telefono: z.string().min(1).max(30).nullish(),
  horarioAtencion: z.string().min(1).max(200).nullish(),
});

export const actualizarSucursalBodySchema = z.object({
  nombre: z.string().min(1).max(150).optional(),
  direccion: z.string().min(1).optional(),
  // `null` limpia el dato; ausente no lo toca.
  telefono: z.string().min(1).max(30).nullish(),
  horarioAtencion: z.string().min(1).max(200).nullish(),
  activa: z.boolean().optional(),
});

export const listarSucursalesQuerySchema = z.object({
  activa: z.coerce.boolean().optional(),
});
