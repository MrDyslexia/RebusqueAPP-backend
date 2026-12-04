import type { FastifyInstance } from "fastify";
import {
  loginBodySchema,
  cambiarEmailPropioBodySchema,
  cambiarPasswordPropiaBodySchema,
  recuperarPasswordBodySchema,
  restablecerPasswordBodySchema,
} from "./auth.schemas.js";
import {
  login,
  logout,
  cambiarEmailPropio,
  cambiarPasswordPropia,
  solicitarRecuperacionPassword,
  restablecerPassword,
} from "./auth.service.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/login", async (request, reply) => {
    const body = loginBodySchema.parse(request.body);
    const result = await login(body);
    return reply.send(result);
  });

  app.post(
    "/auth/logout",
    { preHandler: app.authenticate },
    async (request, reply) => {
      await logout(request.user!.sesionId);
      return reply.status(204).send();
    }
  );

  app.get("/auth/me", { preHandler: app.authenticate }, async (request, reply) => {
    return reply.send({ user: request.user });
  });

  app.patch("/auth/email", { preHandler: app.authenticate }, async (request, reply) => {
    const body = cambiarEmailPropioBodySchema.parse(request.body);
    const result = await cambiarEmailPropio(request.user!, body.currentPassword, body.newEmail);
    return reply.send(result);
  });

  app.patch("/auth/password", { preHandler: app.authenticate }, async (request, reply) => {
    const body = cambiarPasswordPropiaBodySchema.parse(request.body);
    await cambiarPasswordPropia(request.user!, body.currentPassword, body.newPassword);
    return reply.status(204).send();
  });

  // Siempre 202 con el mismo cuerpo exista o no la cuenta (no revela que RUT
  // estan registrados). Todo el trabajo corre en segundo plano.
  app.post("/auth/recuperar-password", async (request, reply) => {
    const body = recuperarPasswordBodySchema.parse(request.body);
    solicitarRecuperacionPassword(body.rut, request.log);
    return reply.status(202).send({
      message: "Si el RUT corresponde a una cuenta con correo registrado, enviamos las instrucciones de recuperación.",
    });
  });

  app.post("/auth/restablecer-password", async (request, reply) => {
    const body = restablecerPasswordBodySchema.parse(request.body);
    await restablecerPassword(body.token, body.newPassword);
    return reply.status(204).send();
  });
}
