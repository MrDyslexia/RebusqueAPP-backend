import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, pool } from "../src/db/index.js";
import { dispositivos, encomiendas, encomiendaEstadoHistorial, posicionesConductor, reportesEntregaFallida, sesiones, sucursales, turnos, usuarios } from "../src/db/schema.js";
import { DEMO_DOMAIN, DEMO_SUCURSALES } from "./demo.data.js";

export async function limpiarDemo() {
  return db.transaction(async (tx) => {
    const demoUsers = await tx.select({ id: usuarios.id }).from(usuarios).where(and(like(usuarios.email, `%${DEMO_DOMAIN}`), sql`${usuarios.id} <> 1`));
    const ids = demoUsers.map((r) => r.id);
    const branchRows = await tx.select({ id: sucursales.id }).from(sucursales).where(inArray(sucursales.nombre, DEMO_SUCURSALES.map((s) => s.nombre)));
    const branchIds = branchRows.map((b) => b.id);
    const parcelRows = ids.length ? await tx.select({ id: encomiendas.id }).from(encomiendas).where(or(inArray(encomiendas.remitenteId, ids), inArray(encomiendas.creadoPor, ids), inArray(encomiendas.conductorAsignadoId, ids))) : [];
    const parcelIds = parcelRows.map((p) => p.id);
    const removed: Record<string, number> = {};
    if (parcelIds.length) {
      removed.historial = (await tx.delete(encomiendaEstadoHistorial).where(inArray(encomiendaEstadoHistorial.encomiendaId, parcelIds)).returning({ id: encomiendaEstadoHistorial.id })).length;
      removed.reportes = (await tx.delete(reportesEntregaFallida).where(inArray(reportesEntregaFallida.encomiendaId, parcelIds)).returning({ id: reportesEntregaFallida.id })).length;
      removed.encomiendas = (await tx.delete(encomiendas).where(inArray(encomiendas.id, parcelIds)).returning({ id: encomiendas.id })).length;
    }
    if (ids.length) {
      removed.posiciones = (await tx.delete(posicionesConductor).where(inArray(posicionesConductor.conductorId, ids)).returning({ id: posicionesConductor.id })).length;
      removed.turnos = (await tx.delete(turnos).where(inArray(turnos.conductorId, ids)).returning({ id: turnos.id })).length;
      removed.sesiones = (await tx.delete(sesiones).where(inArray(sesiones.usuarioId, ids)).returning({ id: sesiones.id })).length;
      removed.dispositivos = (await tx.delete(dispositivos).where(inArray(dispositivos.usuarioId, ids)).returning({ id: dispositivos.id })).length;
      removed.users = (await tx.delete(usuarios).where(and(inArray(usuarios.id, ids), like(usuarios.email, `%${DEMO_DOMAIN}`), sql`${usuarios.id} <> 1`)).returning({ id: usuarios.id })).length;
    }
    if (branchIds.length) removed.sucursales = (await tx.delete(sucursales).where(inArray(sucursales.id, branchIds)).returning({ id: sucursales.id })).length;
    return removed;
  });
}

if (import.meta.main) limpiarDemo().then((counts) => console.log(`Demo eliminada: ${JSON.stringify(counts)}`)).catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => pool.end());
