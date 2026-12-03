import type { InlineImage } from "./mime.js";

// Identidad de El Rebusque para correos transaccionales. Replica el layout de
// los correos de la landing (Rebusque_page/emails/components/layout.tsx):
// cabecera blanca con logo y filete magenta, cuerpo, y pie navy con contactos.
// HTML con tablas y estilos en linea (los clientes de correo no soportan
// CSS externo, flexbox ni filtros).

export const brand = {
  navy: "#0A0A3E",
  pink: "#FF0066",
  // Magenta oscuro para TEXTO pequeño sobre blanco (contraste AA 4.6:1; el
  // #FF0066 puro queda en 3.9:1). Es el "magenta hover" del sistema de diseño.
  pinkText: "#E6005C",
  muted: "#6b7280",
  border: "#e5e7eb",
  bg: "#f4f4f7",
  white: "#ffffff",
} as const;

export const FONT_STACK = "Helvetica, Arial, sans-serif";
const SITE_URL = "https://elrebusque.cl";
const LOGO_CID = "logo-elrebusque";

let logoCache: InlineImage | null = null;

async function loadLogo(): Promise<InlineImage> {
  if (!logoCache) {
    const file = Bun.file(new URL("../../../assets/email/logo-elrebusque.png", import.meta.url));
    logoCache = { cid: LOGO_CID, contentType: "image/png", data: Buffer.from(await file.arrayBuffer()) };
  }
  return logoCache;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Boton "a prueba de clientes": una celda con bgcolor y el <a> como bloque.
export function renderButton(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${brand.pink}" style="background-color:${brand.pink};border-radius:8px">
<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT_STACK};font-size:16px;font-weight:700;line-height:20px;color:${brand.white};text-decoration:none;border-radius:8px">${escapeHtml(label)}</a>
</td></tr></table>`;
}

export const footerTextLines = [
  "El Rebusque — Transporte & Delivery",
  "Maipú: +56 9 8695 8947 · Recoleta: +56 9 6746 3289",
  "contacto@elrebusque.cl · elrebusque.cl",
];

export interface RenderedBrandEmail {
  html: string;
  inlineImages: InlineImage[];
}

export async function renderBrandLayout(input: { preheader: string; bodyHtml: string }): Promise<RenderedBrandEmail> {
  const logo = await loadLogo();
  const year = new Date().getFullYear();
  const footerLink = `color:${brand.white};text-decoration:none`;

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>El Rebusque</title>
</head>
<body style="margin:0;padding:0;background-color:${brand.bg};font-family:${FONT_STACK}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(input.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${brand.bg}" style="background-color:${brand.bg}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background-color:${brand.white};border:1px solid ${brand.border};border-radius:12px;overflow:hidden">

<tr><td align="center" style="padding:28px 32px 20px;background-color:${brand.white};border-bottom:3px solid ${brand.pink}">
<img src="cid:${logo.cid}" alt="El Rebusque" width="180" style="display:block;width:180px;max-width:100%;height:auto;border:0;margin:0 auto">
</td></tr>

<tr><td style="padding:32px;font-family:${FONT_STACK};color:${brand.navy}">
${input.bodyHtml}
</td></tr>

<tr><td bgcolor="${brand.navy}" style="padding:32px;background-color:${brand.navy};font-family:${FONT_STACK}">
<p style="margin:0 0 4px;font-size:14px;font-weight:700;color:${brand.white}">El Rebusque</p>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#b3b3c5">Más de 7 años brindando soluciones de transporte y delivery en la Región Metropolitana. Tu carga, nuestra prioridad.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid #2c2c5c;font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table>
<p style="margin:16px 0 0;font-size:13px;line-height:22px;color:#c9c9d6">
Maipú: <a href="tel:+56986958947" style="${footerLink}">+56 9 8695 8947</a><br>
Recoleta: <a href="tel:+56967463289" style="${footerLink}">+56 9 6746 3289</a><br>
<a href="mailto:contacto@elrebusque.cl" style="${footerLink}">contacto@elrebusque.cl</a>
</p>
<p style="margin:16px 0 0;font-size:13px;font-weight:600">
<a href="https://www.instagram.com/elrebusquetransporte/" style="color:${brand.pink};text-decoration:none">Instagram</a>
<span style="color:#5a5a85;margin:0 8px">·</span>
<a href="${SITE_URL}" style="color:${brand.pink};text-decoration:none">elrebusque.cl</a>
</p>
<p style="margin:20px 0 0;font-size:12px;color:#8e8eab">© ${year} El Rebusque SpA. Todos los derechos reservados.</p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;

  return { html, inlineImages: [logo] };
}
