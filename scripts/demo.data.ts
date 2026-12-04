import { computeDv, isValidRut } from "../src/lib/rut.js";
import { generateCodigoQr, generateNumeroSeguimiento } from "../src/lib/ids.js";

export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Demo12345";
export const DEMO_DOMAIN = "@demo.rebusque.test";
// Sucursales REALES, tal como las publica elrebusque.cl (Contacto/Cobertura).
// La demo no es duena de estas filas: el seed las reutiliza si ya existen y
// limpiar-demo nunca las borra. El esquema no guarda telefono ni horario.
export const DEMO_SUCURSALES = [
  { nombre: "Sucursal Maipú", direccion: "Belarmino Osorio 25, Maipú", telefono: "+56 9 8695 8947", horarioAtencion: "Lunes a viernes 9:00–18:00 · Sábado 9:00–13:00" },
  { nombre: "Sucursal Recoleta", direccion: "Palestina 48, Recoleta", telefono: "+56 9 6746 3289", horarioAtencion: "Lunes a viernes 9:30–18:00 · Sábado cerrado" },
] as const;

const people = [
  ["ejecutivo", "Camila", "Isabel", "Rojas", "Muñoz"], ["ejecutivo", "Matías", "Andrés", "Vega", "Silva"],
  ...["Javiera", "Benjamín", "Valentina", "Tomás", "Fernanda", "Diego", "Antonia", "Nicolás"].map((n, i) => ["conductor", n, ["Alejandra", "Ignacio", "Belén", "Andrés", "Paz", "Esteban", "Constanza", "Felipe"][i]!, ["Pérez", "Soto", "Araya", "Díaz", "Torres", "Contreras", "Flores", "Sepúlveda"][i]!, ["Lagos", "Vidal", "Navarro", "Cáceres", "Riquelme", "Carrasco", "Guzmán", "Mella"][i]!]),
  ...["Sofía", "Martín", "Isidora", "Agustín", "Emilia", "Vicente", "Florencia", "Joaquín", "Amanda", "Gabriel", "Catalina", "Lucas", "Josefa", "Maximiliano"].map((n, i) => ["cliente", n, ["Paz", "José", "Antonia", "Ignacio", "Belén", "Antonio", "Fernanda", "Andrés", "Isabel", "Alberto", "Francisca", "Eduardo", "Soledad", "Patricio"][i]!, ["González", "Rodríguez", "López", "Hernández", "Martínez", "García", "Fuentes", "Vargas", "Castro", "Reyes", "Gutiérrez", "Álvarez", "Romero", "Morales"][i]!, ["Bravo", "Pino", "Valdés", "Molina", "Ortega", "Silva", "Rojas", "Espinoza", "Torres", "Núñez", "Campos", "Figueroa", "Leiva", "Herrera"][i]!]),
] as string[][];

export function demoRut(body: string): string { return `${body}-${computeDv(body)}`; }

export const DEMO_CONDUCTORES = Array.from({ length: 8 }, (_, i) => {
  const index = i + 2;
  const body = String(31_000_001 + index * 137);
  return { body, rut: demoRut(body), nombre: ["Javiera", "Benjamín", "Valentina", "Tomás", "Fernanda", "Diego", "Antonia", "Nicolás"][i]! , apellido: ["Pérez", "Soto", "Araya", "Díaz", "Torres", "Contreras", "Flores", "Sepúlveda"][i]! };
});

export function buildDemoUsers(passwordHash: string) {
  if (DEMO_PASSWORD.length < 8 || DEMO_PASSWORD.length > 12) throw new Error("DEMO_PASSWORD debe tener entre 8 y 12 caracteres");
  return people.map(([rol, primerNombre, segundoNombre, primerApellido, segundoApellido], i) => {
    const body = String(31_000_001 + i * 137);
    const rut = demoRut(body);
    if (!isValidRut(rut) || rut === "20147725-5") throw new Error(`RUT demo inválido: ${rut}`);
    const slug = `${primerNombre}-${primerApellido}-${i + 1}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return { rut, email: `${slug}${DEMO_DOMAIN}`, passwordHash, rol: rol as "ejecutivo" | "conductor" | "cliente", primerNombre, segundoNombre, primerApellido, segundoApellido, activo: true };
  });
}

export const estados = ["procesando", "asignada", "en_ruta", "retirado", "en_sucursal", "en_reparto", "entregada", "fallida", "finalizada"] as const;
export type DemoEstado = typeof estados[number];
export const DEMO_FAILURE_MOTIVES = [
  "No había moradores en el domicilio",
  "Dirección incompleta o inexistente",
  "El destinatario rechazó la encomienda",
  "Local cerrado al momento de la entrega",
  "El destinatario no contestó el teléfono",
  "Acceso al domicilio restringido por conserjería",
] as const;

const destinatarios = [
  "Daniela Paz Arancibia Soto", "Felipe Andrés Cárdenas Rojas", "María José Alarcón Vera", "Cristóbal Ignacio Paredes Silva", "Francisca Belén Olivares Mella",
  "Sebastián Nicolás Farías López", "Carolina Andrea Sanhueza Díaz", "Pablo Esteban Sepúlveda Ruiz", "Camila Fernanda Bustos Leiva", "Rodrigo Javier Carrasco Vidal",
  "Valentina Ignacia Riquelme Torres", "Jorge Eduardo Molina Reyes", "Constanza Paz Godoy Fuentes", "Diego Alonso Cáceres Núñez", "Macarena Isabel Valdés Castro",
  "Andrés Felipe Espinoza Bravo", "Paula Andrea Figueroa Lagos", "Benjamín Tomás Herrera Pino", "Natalia Belén Núñez Campos", "Matías Alejandro Ortega Muñoz",
  "Javiera Soledad Mardones Ruiz", "Ignacio Martín Oyarzún Rojas", "Antonia Paz Saavedra Díaz", "Vicente Alonso Tapia González", "Fernanda Isabel Jara Contreras",
  "Tomás Gabriel Navarro Silva", "Josefa Emilia Araya Paredes", "Maximiliano José Gutiérrez Soto", "Catalina Belén Toledo Vargas", "Francisco Javier Mellado Ríos",
  "Isidora Antonia Gallardo León", "Gabriel Esteban Pizarro Rojas", "Emilia Trinidad Sepúlveda Mora", "Nicolás Alejandro Vera Fuentes", "Florencia Maite Rojas Cisternas",
  "Martín Ignacio Rivas Alarcón", "Amanda Sofía Cortés Valenzuela", "Joaquín Andrés Leiva Morales", "Sofía Ignacia Parra Salinas", "Agustín Benjamín Silva Arancibia",
  "Elena Patricia Zamora Pérez", "Héctor Manuel Lagos Muñoz", "Teresa del Carmen Rojas Vidal", "Luis Alberto Muñoz Herrera", "Marcela Soledad Castro Díaz",
  "Patricio Enrique Valenzuela Soto", "Claudia Verónica Reyes Mella", "René Alejandro Fuentes Pino", "Mónica Isabel Contreras Vega", "Óscar Mauricio Vidal Riquelme",
  "Ferretería Los Aromos", "Botillería El Faro", "Comercial San Pablo", "Panadería La Espiga", "Repuestos Vicuña Mackenna", "Librería Plaza Ñuñoa",
];

const calles = ["Av. Irarrázaval", "Los Leones", "Av. Apoquindo", "Walker Martínez", "Gran Avenida José Miguel Carrera", "Av. Ecuador", "San Pablo", "Av. La Florida", "José Pedro Alessandri", "Av. Grecia", "Las Perdices", "Av. Recoleta", "El Guanaco", "Av. Independencia", "Departamental", "Av. Pajaritos", "Camino a Melipilla", "Av. Américo Vespucio", "Manuel Rodríguez", "Av. Tobalaba"];
const comunas = ["Ñuñoa", "Providencia", "Las Condes", "La Florida", "Maipú", "Recoleta", "Independencia", "San Miguel", "Estación Central", "Pudahuel", "Puente Alto", "Macul", "La Reina", "Quilicura", "Huechuraba", "Cerrillos", "Peñalolén", "Vitacura", "Lo Prado", "Santiago"];
const direccionesEntrega = Array.from({ length: 80 }, (_, i) => {
  const calle = calles[i % calles.length]!;
  const numero = 180 + ((i * 137) % 8900);
  const depto = i % 3 === 0 ? `, depto. ${12 + (i % 46)}` : i % 5 === 0 ? `, casa ${i % 80 + 1}` : "";
  return `${calle} ${numero}${depto}, ${comunas[Math.floor(i / calles.length)]}`;
});
const direccionesRetiro = Array.from({ length: 24 }, (_, i) => `${calles[(i * 3 + 4) % calles.length]} ${340 + i * 211}, ${comunas[(i * 5 + 2) % comunas.length]}`);
const tarifas = [3500, 4500, 6000, 8500, 12000, 18000, 25000, 38000] as const;

function partesChile(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
}

function fechaComercial(now: Date, diasAtras: number, indice: number): Date {
  const hoy = partesChile(now);
  const calendario = new Date(Date.UTC(hoy.year!, hoy.month! - 1, hoy.day! - diasAtras));
  const year = calendario.getUTCFullYear();
  const month = calendario.getUTCMonth() + 1;
  const day = calendario.getUTCDate();
  const ahoraHora = hoy.hour!;
  const hour = diasAtras === 0 ? Math.max(8, Math.min(19, ahoraHora - 1)) : 8 + ((indice * 7 + 2) % 12);
  const minute = (indice * 11) % 60;
  const wallClock = Date.UTC(year, month - 1, day, hour, minute);
  const guess = new Date(wallClock);
  const localParts = partesChile(guess);
  const localAsUtc = Date.UTC(localParts.year!, localParts.month! - 1, localParts.day!, localParts.hour!, localParts.minute!, localParts.second!);
  return new Date(wallClock - (localAsUtc - guess.getTime()));
}

function diasHistoricosPesados(now: Date): number[] {
  const base = partesChile(now);
  const offsets: number[] = [];
  for (let daysAgo = 1; daysAgo <= 30; daysAgo++) {
    const date = new Date(Date.UTC(base.year!, base.month! - 1, base.day! - daysAgo));
    const peso = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 1 : 4;
    for (let i = 0; i < peso; i++) offsets.push(daysAgo);
  }
  return offsets;
}

const historyByState: Record<DemoEstado, DemoEstado[]> = {
  procesando: ["procesando"], asignada: ["procesando", "asignada"], en_ruta: ["procesando", "asignada", "en_ruta"],
  retirado: ["procesando", "asignada", "en_ruta", "retirado"], en_sucursal: ["procesando", "asignada", "en_reparto", "fallida", "en_sucursal"],
  en_reparto: ["procesando", "asignada", "en_reparto"], entregada: ["procesando", "asignada", "en_reparto", "entregada"],
  fallida: ["procesando", "asignada", "en_reparto", "fallida", "en_sucursal", "asignada", "en_reparto", "fallida", "en_sucursal"],
  finalizada: ["procesando", "finalizada"],
};

export function buildDemoHistory(estado: DemoEstado, start: Date, actorId: number) {
  const states = historyByState[estado];
  return states.map((state, i) => ({ estado: state, cambiadoPor: state === "finalizada" && i === 1 ? null : actorId, createdAt: new Date(start.getTime() + i * 60_000).toISOString() }));
}

export function buildDemoEncomiendas(users: { id: number; rol: string }[], sucursalIds: number[], now = new Date()) {
  const executives = users.filter((u) => u.rol === "ejecutivo");
  const drivers = users.filter((u) => u.rol === "conductor");
  const clients = users.filter((u) => u.rol === "cliente");
  if (executives.length !== 2 || drivers.length !== 8 || clients.length !== 14 || sucursalIds.length !== 2) {
    throw new Error("Dataset demo requiere 2 ejecutivos, 8 conductores, 14 clientes y 2 sucursales");
  }
  const offsets = diasHistoricosPesados(now);
  return Array.from({ length: 120 }, (_, i) => {
    const estado: DemoEstado = i < 50 ? "entregada" : i < 70 ? "finalizada" : i < 78 ? "procesando" : i < 86 ? "asignada" : i < 94 ? "en_ruta" : i < 102 ? "retirado" : i < 110 ? "en_reparto" : "en_sucursal";
    const activeIndex = i - 70;
    const diasAtras = i < 70 ? offsets[i % offsets.length]! : activeIndex < 16 ? 0 : activeIndex % 2;
    const created = fechaComercial(now, diasAtras, i);
    const driverIndex = i >= 78 && i < 86 ? i - 78 : (i * 3 + Math.floor(i / 7)) % drivers.length;
    const driver = drivers[driverIndex]!;
    const requiereRetiro = estado === "en_ruta" || estado === "retirado" || (i % 5 === 0);
    const nombre = destinatarios[i % destinatarios.length]!;
    const telefono = String(51_000_000 + i * 37).slice(-8);
    const motivo = estado === "en_sucursal" ? DEMO_FAILURE_MOTIVES[(i - 110) % DEMO_FAILURE_MOTIVES.length]! : undefined;
    const origenIdx = (i * 2 + Math.floor(i / 9)) % sucursalIds.length;
    const sucursalOrigen = sucursalIds[origenIdx]!;
    // Con dos sucursales, el destino es siempre la otra (nunca de una sucursal a si misma).
    const sucursalDestino = sucursalIds[(origenIdx + 1) % sucursalIds.length]!;
    return {
      numeroSeguimiento: generateNumeroSeguimiento(), codigoQr: generateCodigoQr(), remitenteId: clients[(i * 5 + Math.floor(i / 6)) % clients.length]!.id,
      destinatarioNombre: nombre, destinatarioTelefono: `+56 9 ${telefono.slice(0, 4)} ${telefono.slice(4)}`,
      destinatarioRut: demoRut(String(33_000_001 + i * 101)), direccionEnvio: direccionesEntrega[(i * 7 + Math.floor(i / 5)) % direccionesEntrega.length]!,
      direccionRetiro: requiereRetiro ? direccionesRetiro[(i * 5 + Math.floor(i / 6)) % direccionesRetiro.length]! : null,
      sucursalOrigenId: sucursalOrigen, sucursalDestinoId: i % 4 === 0 ? sucursalDestino : null,
      estado: estado === "en_sucursal" ? "en_sucursal" as const : estado,
      conductorAsignadoId: estado === "procesando" || estado === "finalizada" && i % 2 === 0 ? null : driver.id,
      intentosFallidos: estado === "en_sucursal" ? 1 : 0,
      totalAPagar: String(tarifas[(i * 5 + Math.floor(i / 8)) % tarifas.length]!), tipoDocumento: i % 5 === 0 ? "factura" as const : "boleta" as const,
      formaPago: (["transferencia", "debito", "credito", "efectivo"] as const)[(i * 3 + Math.floor(i / 4)) % 4]!, estadoPago: i % 3 === 0 ? "pagado" as const : "por_pagar" as const,
      creadoPor: executives[(i * 3 + Math.floor(i / 5)) % executives.length]!.id, createdAt: created.toISOString(), updatedAt: created.toISOString(), demoFinalState: estado,
      demoFailureMotivo: motivo,
    };
  });
}
