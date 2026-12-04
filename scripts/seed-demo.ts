import { and, eq, inArray } from "drizzle-orm";
import { db, pool } from "../src/db/index.js";
import { encomiendas, encomiendaEstadoHistorial, reportesEntregaFallida, sucursales, turnos, usuarios } from "../src/db/schema.js";
import { hashPassword } from "../src/lib/security.js";
import { buildDemoEncomiendas, buildDemoHistory, buildDemoUsers, DEMO_DOMAIN, DEMO_PASSWORD, DEMO_SUCURSALES } from "./demo.data.js";

async function main() {
  // El marcador único del seed es el dominio reservado completo.
  const demos = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, `seed-marker${DEMO_DOMAIN}`)).limit(1);
  const anyDemo = await pool.query("SELECT id FROM usuarios WHERE email LIKE $1 LIMIT 1", [`%${DEMO_DOMAIN}`]);
  if (demos.length || anyDemo.rowCount) {
    if (!process.argv.includes("--reset")) { console.log("Ya existen usuarios demo. No se realizaron cambios."); return; }
    const { limpiarDemo } = await import("./limpiar-demo.js");
    await limpiarDemo();
  }
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const counts = await db.transaction(async (tx) => {
    const adminRows = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.id, 1)).limit(1);
    const ownerId = adminRows[0]?.id ?? null;
    const insertedUsers = await tx.insert(usuarios).values(buildDemoUsers(passwordHash).map((u) => ({ ...u, creadoPor: ownerId }))).returning({ id: usuarios.id, rol: usuarios.rol });
    // Sucursales reales: se reutilizan si existen (por nombre) y solo se crean las que faltan.
    // Si ya existen, se sincronizan telefono/horario reales (los datos de contacto
    // son parte de la demo y pueden venir de una base que no los tenia).
    for (const s of DEMO_SUCURSALES) {
      await tx.update(sucursales).set({ telefono: s.telefono, horarioAtencion: s.horarioAtencion }).where(eq(sucursales.nombre, s.nombre));
    }
    const existentes = await tx.select({ id: sucursales.id, nombre: sucursales.nombre }).from(sucursales).where(inArray(sucursales.nombre, DEMO_SUCURSALES.map((s) => s.nombre)));
    const faltantes = DEMO_SUCURSALES.filter((s) => !existentes.some((e) => e.nombre === s.nombre));
    const creadas = faltantes.length ? await tx.insert(sucursales).values(faltantes.map((s) => ({ ...s, activa: true }))).returning({ id: sucursales.id, nombre: sucursales.nombre }) : [];
    const branches = [...existentes, ...creadas];
    const ids = DEMO_SUCURSALES.map((s) => branches.find((b) => b.nombre === s.nombre)!.id);
    const drivers = insertedUsers.filter((u) => u.rol === "conductor");
    const execs = insertedUsers.filter((u) => u.rol === "ejecutivo");
    const today = new Date();
    const date = (delta: number) => new Date(today.getTime() + delta * 86_400_000).toISOString().slice(0, 10);
    const shifts = await tx.insert(turnos).values(drivers.flatMap((d, i) => [-3, -2, -1, 0, 1, 2, 3].map((offset) => ({ conductorId: d.id, sucursalId: ids[i % ids.length]!, fecha: date(offset), horaInicio: "08:00:00", horaFin: "17:00:00" })))).returning({ id: turnos.id });
    const records = buildDemoEncomiendas(insertedUsers, ids, today);
    const saved = [];
    for (const row of records) {
      const { demoFinalState, demoFailureMotivo, ...values } = row;
      const [savedRow] = await tx.insert(encomiendas).values(values).returning({ id: encomiendas.id, remitenteId: encomiendas.remitenteId, conductorAsignadoId: encomiendas.conductorAsignadoId, estado: encomiendas.estado, createdAt: encomiendas.createdAt });
      const hist = buildDemoHistory(demoFinalState, new Date(savedRow!.createdAt), execs[0]!.id);
      await tx.insert(encomiendaEstadoHistorial).values(hist.map((h) => ({ ...h, encomiendaId: savedRow!.id })));
      if (hist.some((h) => h.estado === "fallida")) await tx.insert(reportesEntregaFallida).values({ encomiendaId: savedRow!.id, conductorId: savedRow!.conductorAsignadoId ?? drivers[0]!.id, motivo: demoFailureMotivo ?? "No había moradores en el domicilio" });
      saved.push(demoFinalState);
    }
    return { users: insertedUsers.length, branches: branches.length, shifts: shifts.length, encomiendas: records.length, states: saved.reduce<Record<string, number>>((acc, state) => (acc[state] = (acc[state] ?? 0) + 1, acc), {}) };
  });
  console.log(`Demo creada: ${JSON.stringify(counts)}`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => pool.end());
