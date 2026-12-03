import { randomBytes } from "node:crypto";

// Imagen incrustada en el HTML via `<img src="cid:...">`. Se manda dentro del
// propio correo (multipart/related), asi se ve aunque el cliente bloquee
// imagenes remotas y no depende de ninguna URL publica.
export interface InlineImage {
  cid: string;
  contentType: string;
  data: Buffer;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  inlineImages?: InlineImage[];
}

export interface MailSender {
  name: string;
  address: string;
}

// Un CR/LF en cualquier cabecera permitiria inyectar cabeceras (p. ej. Bcc).
function assertSingleLine(value: string, field: string): string {
  if (/[\r\n]/.test(value)) throw new Error(`Cabecera de correo invalida (${field}): contiene salto de linea`);
  return value;
}

// Palabras codificadas RFC 2047 para texto no ASCII (tildes, ñ).
function encodeHeaderText(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function wrap76(base64: string): string {
  return (base64.match(/.{1,76}/g) ?? []).join("\r\n");
}

function base64Wrapped(value: string): string {
  return wrap76(Buffer.from(value, "utf8").toString("base64"));
}

// Estructura:
//   multipart/alternative
//     text/plain
//     multipart/related
//       text/html
//       image/* (Content-ID)  <- una por imagen incrustada
// Se devuelve en base64url, que es lo que espera `users.messages.send` (`raw`).
export function buildRawMessage(sender: MailSender, message: MailMessage): string {
  const to = assertSingleLine(message.to, "to");
  const address = assertSingleLine(sender.address, "from");
  const fromName = encodeHeaderText(assertSingleLine(sender.name, "from-name"));
  const subject = encodeHeaderText(assertSingleLine(message.subject, "subject"));
  const alternative = `rebusque_alt_${randomBytes(12).toString("hex")}`;
  const related = `rebusque_rel_${randomBytes(12).toString("hex")}`;

  const lines = [
    `From: ${fromName} <${address}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${alternative}"`,
    "",
    `--${alternative}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Wrapped(message.text),
    `--${alternative}`,
    `Content-Type: multipart/related; boundary="${related}"`,
    "",
    `--${related}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Wrapped(message.html),
  ];

  for (const image of message.inlineImages ?? []) {
    const cid = assertSingleLine(image.cid, "cid");
    const contentType = assertSingleLine(image.contentType, "content-type");
    lines.push(
      `--${related}`,
      `Content-Type: ${contentType}`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${cid}>`,
      "Content-Disposition: inline",
      "",
      wrap76(image.data.toString("base64"))
    );
  }

  lines.push(`--${related}--`, `--${alternative}--`, "");
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}
