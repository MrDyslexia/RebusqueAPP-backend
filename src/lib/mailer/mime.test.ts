import { describe, expect, test } from "bun:test";
import { buildRawMessage } from "./mime.js";

const sender = { name: "El Rebusque", address: "contacto@elrebusque.cl" };
const message = {
  to: "persona@example.com",
  subject: "Recupera tu contraseña",
  text: "Hola ñandú, abre el enlace",
  html: "<p>Hola ñandú</p>",
};

function decode(raw: string): string {
  return Buffer.from(raw, "base64url").toString("utf8");
}

describe("buildRawMessage", () => {
  test("incluye cabeceras From/To/MIME y las dos partes", () => {
    const mime = decode(buildRawMessage(sender, message));
    expect(mime).toContain("From: El Rebusque <contacto@elrebusque.cl>");
    expect(mime).toContain("To: persona@example.com");
    expect(mime).toContain("MIME-Version: 1.0");
    expect(mime).toContain("multipart/alternative");
    expect(mime).toContain('Content-Type: text/plain; charset="UTF-8"');
    expect(mime).toContain('Content-Type: text/html; charset="UTF-8"');
  });

  test("codifica el asunto no ASCII como palabra codificada UTF-8", () => {
    const mime = decode(buildRawMessage(sender, message));
    const asunto = /Subject: =\?UTF-8\?B\?(.+?)\?=/.exec(mime);
    expect(asunto).not.toBeNull();
    expect(Buffer.from(asunto![1]!, "base64").toString("utf8")).toBe("Recupera tu contraseña");
  });

  test("los cuerpos viajan en base64 y se recuperan intactos", () => {
    const mime = decode(buildRawMessage(sender, message));
    const textoB64 = Buffer.from(message.text, "utf8").toString("base64");
    expect(mime).toContain(textoB64);
  });

  test("incrusta imagenes por Content-ID dentro de multipart/related", () => {
    const png = Buffer.from("89504e470d0a1a0a", "hex");
    const mime = decode(
      buildRawMessage(sender, {
        ...message,
        html: '<img src="cid:logo-x">',
        inlineImages: [{ cid: "logo-x", contentType: "image/png", data: png }],
      })
    );
    expect(mime).toContain("multipart/related");
    expect(mime).toContain("Content-Type: image/png");
    expect(mime).toContain("Content-ID: <logo-x>");
    expect(mime).toContain("Content-Disposition: inline");
    expect(mime).toContain(png.toString("base64"));
    // las dos particiones cierran en orden: related primero, alternative despues
    expect(mime.indexOf("--rebusque_rel_")).toBeLessThan(mime.indexOf("--rebusque_alt_", mime.indexOf("--rebusque_rel_")));
  });

  test("rechaza CR/LF en el Content-ID", () => {
    const data = Buffer.from("x");
    expect(() => buildRawMessage(sender, { ...message, inlineImages: [{ cid: "a\r\nX: y", contentType: "image/png", data }] })).toThrow();
  });

  test("rechaza saltos de linea en cabeceras (inyeccion de cabeceras)", () => {
    expect(() => buildRawMessage(sender, { ...message, to: "a@b.cl\r\nBcc: victima@x.cl" })).toThrow();
    expect(() => buildRawMessage(sender, { ...message, subject: "Hola\nBcc: x@y.cl" })).toThrow();
  });
});
