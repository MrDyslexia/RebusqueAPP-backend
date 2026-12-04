import { describe, expect, test } from "bun:test";
import { buildDemoEncomiendas, buildDemoHistory, demoRut, estados } from "./demo.data.js";
import { isValidRut } from "../src/lib/rut.js";

describe("generadores demo", () => {
  test("genera RUT válido no coincidente con administrador real", () => {
    for (const body of ["31000001", "31123456", "31999999"]) {
      const rut = demoRut(body);
      expect(isValidRut(rut)).toBe(true);
      expect(rut).not.toBe("20147725-5");
    }
  });
  test("cada estado tiene historial ordenado que termina en el estado operativo esperado", () => {
    for (const estado of estados) {
      const history = buildDemoHistory(estado, new Date("2026-12-03T12:00:00Z"), 7);
      expect(history.length).toBeGreaterThan(0);
      expect(history.every((row, i) => i === 0 || Date.parse(row.createdAt) > Date.parse(history[i - 1]!.createdAt))).toBe(true);
      expect(history.at(-1)!.estado).toBe(estado === "fallida" ? "en_sucursal" : estado);
      if (estado === "fallida") expect(history.filter((row) => row.estado === "fallida").length).toBeGreaterThan(0);
    }
  });
  test("hay trabajo asignado hoy para primer conductor demo", () => {
    const now = new Date("2026-12-03T12:00:00Z");
    const users = [
      ...Array.from({ length: 2 }, (_, id) => ({ id: id + 1, rol: "ejecutivo" })),
      ...Array.from({ length: 8 }, (_, id) => ({ id: id + 3, rol: "conductor" })),
      ...Array.from({ length: 14 }, (_, id) => ({ id: id + 11, rol: "cliente" })),
    ];
    const rows = buildDemoEncomiendas(users, [1, 2, 3], now);
    expect(rows.some((row) => row.demoFinalState === "asignada" && row.conductorAsignadoId === 3 && row.createdAt.slice(0, 10) === now.toISOString().slice(0, 10))).toBe(true);
  });
  test("dataset demo tiene variedad profesional, precios y reloj operativo", () => {
    const now = new Date("2026-12-03T15:00:00Z");
    const users = [
      ...Array.from({ length: 2 }, (_, i) => ({ id: i + 1, rol: "ejecutivo" })),
      ...Array.from({ length: 8 }, (_, i) => ({ id: i + 3, rol: "conductor" })),
      ...Array.from({ length: 14 }, (_, i) => ({ id: i + 11, rol: "cliente" })),
    ];
    const rows = buildDemoEncomiendas(users, [101, 102, 103], now) as Array<Record<string, unknown>>;
    const text = (row: Record<string, unknown>, key: string) => String(row[key] ?? "");
    expect(rows).toHaveLength(120);
    expect(new Set(rows.map((r) => text(r, "destinatarioNombre"))).size).toBeGreaterThanOrEqual(50);
    expect(rows.every((r) => !/^Destinatario \d+$/.test(text(r, "destinatarioNombre")))).toBe(true);
    expect(rows.every((r) => /^\+56 9 \d{4} \d{4}$/.test(text(r, "destinatarioTelefono")))).toBe(true);
    expect(rows.every((r) => isValidRut(text(r, "destinatarioRut")))).toBe(true);
    expect(new Set(rows.map((r) => text(r, "direccionEnvio"))).size).toBeGreaterThanOrEqual(30);
    const tariff = new Set([3500, 4500, 6000, 8500, 12000, 18000, 25000, 38000]);
    expect(rows.every((r) => tariff.has(Number(r.totalAPagar)))).toBe(true);
    expect(new Set(rows.map((r) => Number(r.totalAPagar))).size).toBeGreaterThanOrEqual(6);
    expect(new Set(rows.map((r) => text(r, "demoFailureMotivo")).filter(Boolean)).size).toBeGreaterThanOrEqual(5);
    const hour = (stamp: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", hourCycle: "h23" }).format(new Date(stamp)));
    expect(rows.every((r) => hour(text(r, "createdAt")) >= 8 && hour(text(r, "createdAt")) < 20)).toBe(true);
    expect(rows.filter((r) => ["entregada", "finalizada"].includes(text(r, "demoFinalState")) && Date.parse(text(r, "createdAt")) < now.getTime()).length).toBeGreaterThanOrEqual(66);
    const weekDays = rows.filter((r) => Date.parse(text(r, "createdAt")) < now.getTime()).map((r) => new Date(text(r, "createdAt")).toLocaleDateString("en-US", { timeZone: "America/Santiago", weekday: "short" }));
    expect(weekDays.filter((day) => day !== "Sat" && day !== "Sun").length).toBeGreaterThan(weekDays.filter((day) => day === "Sat" || day === "Sun").length);
    for (const state of ["procesando", "asignada", "en_ruta", "retirado", "en_reparto", "en_sucursal"]) {
      expect(rows.filter((r) => text(r, "demoFinalState") === state).length).toBeGreaterThanOrEqual(8);
    }
    for (const driverId of users.filter((u) => u.rol === "conductor").map((u) => u.id)) {
      expect(rows.some((r) => text(r, "demoFinalState") === "asignada" && r.conductorAsignadoId === driverId && text(r, "createdAt").slice(0, 10) === now.toISOString().slice(0, 10))).toBe(true);
    }
  });
});
