import Fastify from "fastify";
import websocket from "@fastify/websocket";
import cors from "@fastify/cors";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { healthRoutes } from "./routes/health.js";
import authPlugin from "./plugins/auth.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { usuariosRoutes } from "./modules/usuarios/usuarios.routes.js";
import { encomiendasRoutes } from "./modules/encomiendas/encomiendas.routes.js";
import { sucursalesRoutes } from "./modules/sucursales/sucursales.routes.js";
import { turnosRoutes } from "./modules/turnos/turnos.routes.js";
import { posicionesRoutes } from "./modules/posiciones/posiciones.routes.js";
import { registrarPosicionBodySchema } from "./modules/posiciones/posiciones.schemas.js";
import { registrarPosicion } from "./modules/posiciones/posiciones.service.js";
import { purgarPosicionesAntiguas } from "./modules/posiciones/posiciones.service.js";
import { AppError } from "./lib/errors.js";
import { resolveUserFromToken } from "./plugins/auth.js";
import { registerConnection, iniciarKeepAlive } from "./realtime/broadcaster.js";
import { revalidarUsuarioActivo } from "./modules/usuarios/usuarios.service.js";

const app = Fastify({
  logger: true,
});

app.setErrorHandler((error, _request, reply) => {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: "validation_error",
      message: "Datos de entrada invalidos",
      issues: error.flatten().fieldErrors,
    });
  }

  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      error: error.code,
      message: error.message,
    });
  }

  app.log.error(error);
  return reply.status(500).send({
    error: "internal_error",
    message: "Error interno del servidor",
  });
});

await app.register(cors, {
  origin: env.CORS_ALLOWED_ORIGINS,
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
});
await app.register(websocket);
await app.register(authPlugin);
await app.register(healthRoutes);
await app.register(authRoutes);
await app.register(usuariosRoutes);
await app.register(encomiendasRoutes);
await app.register(sucursalesRoutes);
await app.register(turnosRoutes);
await app.register(posicionesRoutes);

// Sincronizacion en tiempo real (backend.md): mantiene sincronizados todos
// los clientes conectados ante cambios de estado/asignacion de encomiendas.
// Autenticacion via query string (?token=...) porque el handshake de
// WebSocket del navegador no permite mandar headers custom.
app.get(
  "/ws",
  {
    websocket: true,
    preValidation: async (request, reply) => {
      const token = (request.query as { token?: string } | undefined)?.token;
      if (!token) {
        return reply.code(401).send({ error: "unauthorized", message: "token requerido en ?token=" });
      }
      const user = await resolveUserFromToken(token);
      if (!user) {
        return reply.code(401).send({ error: "unauthorized", message: "token invalido o expirado" });
      }
      request.user = user;
    },
  },
  async (socket, request) => {
    // Revalida que la cuenta siga activa justo antes de registrar: cierra la
    // carrera en la que un handshake resolvio el token con la cuenta activa,
    // se pauso, y se registra despues de que un admin la desactivo (ese socket
    // no estaria en el mapa al cerrar conexiones).
    if (!(await revalidarUsuarioActivo(request.user!.id))) {
      socket.close(4001, "cuenta desactivada");
      return;
    }
    registerConnection(socket, request.user!);
    socket.send(JSON.stringify({ type: "conectado", data: { userId: request.user!.id, rol: request.user!.rol } }));
    socket.on("message", async (raw) => {
      try {
        const message = JSON.parse(raw.toString()) as { type?: unknown; data?: unknown };
        if (message.type !== "posicion_actualizada") return;
        // Revalida en cada mensaje: si desactivaron la cuenta con el socket ya
        // abierto (y el cierre no alcanzo por una carrera), esto lo corta igual.
        if (!(await revalidarUsuarioActivo(request.user!.id))) {
          socket.close(4001, "cuenta desactivada");
          return;
        }
        const input = registrarPosicionBodySchema.parse(message.data);
        const posicion = await registrarPosicion(request.user!, input);
        socket.send(JSON.stringify({ type: "posicion_confirmada", data: { capturadoAt: posicion.capturadoAt } }));
      } catch (error) {
        const message = error instanceof Error ? error.message : "No se pudo registrar la posición";
        socket.send(JSON.stringify({ type: "posicion_rechazada", data: { message } }));
      }
    });
  }
);

try {
  await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(`RebusqueApp backend escuchando en ${env.HOST}:${env.PORT}`);

  // Retencion de posiciones (14 dias, ver posiciones.service.ts): in-process,
  // sin cron ni infra externa -- corre una vez poco despues de bootear y
  // despues cada 24h mientras el proceso siga vivo. Si el backend llegara a
  // correr en mas de una replica, cada una dispara su propio DELETE
  // (idempotente por el WHERE de fecha, solo trabajo duplicado, no corrompe
  // nada) -- aceptable a la escala de un solo contenedor backend actual.
  const PURGA_INTERVALO_MS = 24 * 60 * 60 * 1000;
  async function ejecutarPurgaPosiciones() {
    try {
      const borradas = await purgarPosicionesAntiguas();
      if (borradas > 0) app.log.info(`Purga de posiciones: ${borradas} filas borradas (>14 dias)`);
    } catch (err) {
      app.log.error(err, "Fallo la purga periodica de posiciones");
    }
  }
  setTimeout(ejecutarPurgaPosiciones, 60_000);
  setInterval(ejecutarPurgaPosiciones, PURGA_INTERVALO_MS);

  // Keepalive de transporte WS (ver broadcaster.ts): sin esto, una conexion
  // medio abierta (caida de red abrupta, proceso suspendido) queda en el
  // registro de presencia para siempre porque socket.OPEN no lo detecta.
  iniciarKeepAlive();
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
