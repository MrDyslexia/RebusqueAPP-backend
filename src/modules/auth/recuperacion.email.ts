import type { MailMessage } from "../../lib/mailer/index.js";
import {
  brand,
  escapeHtml,
  FONT_STACK,
  footerTextLines,
  renderBrandLayout,
  renderButton,
} from "../../lib/mailer/brand-layout.js";

export async function buildPasswordResetEmail(input: {
  to: string;
  nombre: string | null;
  resetUrl: string;
  ttlMinutes: number;
}): Promise<MailMessage> {
  const { to, resetUrl, ttlMinutes } = input;
  const nombre = input.nombre?.trim() || null;
  const saludo = nombre ? `Hola ${nombre},` : "Hola,";
  const vigencia = ttlMinutes % 60 === 0 && ttlMinutes >= 60
    ? `${ttlMinutes / 60} ${ttlMinutes === 60 ? "hora" : "horas"}`
    : `${ttlMinutes} minutos`;
  const preheader = "Elige una nueva contraseña para tu cuenta de El Rebusque.";

  const text = [
    "RECUPERACIÓN DE CONTRASEÑA",
    "",
    saludo,
    "",
    "Recibimos una solicitud para restablecer la contraseña de tu cuenta de El Rebusque.",
    "Para elegir una nueva, abre este enlace:",
    "",
    resetUrl,
    "",
    `El enlace vence en ${vigencia} y solo se puede usar una vez.`,
    "Si no pediste este cambio, ignora este correo: tu contraseña actual sigue funcionando.",
    "Por tu seguridad, nunca te pediremos tu contraseña por correo ni por teléfono.",
    "",
    "--",
    ...footerTextLines,
  ].join("\n");

  const p = `margin:0 0 20px;font-size:15px;line-height:24px;color:${brand.navy}`;
  const bodyHtml = `
<p style="margin:0 0 4px;font-family:${FONT_STACK};font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${brand.pinkText}">Recuperación de contraseña</p>
<h1 style="margin:0 0 16px;font-family:${FONT_STACK};font-size:24px;line-height:30px;font-weight:800;color:${brand.navy}">${escapeHtml(saludo)} restablece tu contraseña</h1>
<p style="${p};font-family:${FONT_STACK}">Recibimos una solicitud para restablecer la contraseña de tu cuenta de El Rebusque. Pulsa el botón para elegir una nueva.</p>
<div style="margin:0 0 24px">${renderButton("Elegir nueva contraseña", resetUrl)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr>
<td bgcolor="${brand.bg}" style="background-color:${brand.bg};border-radius:8px;border:1px solid ${brand.border};padding:14px 16px;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:${brand.navy}">
<strong>El enlace vence en ${escapeHtml(vigencia)}</strong> y solo se puede usar una vez.
</td></tr></table>
<p style="margin:0 0 6px;font-family:${FONT_STACK};font-size:13px;line-height:20px;color:${brand.muted}">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
<p style="margin:0 0 24px;font-family:${FONT_STACK};font-size:13px;line-height:20px;word-break:break-all"><a href="${escapeHtml(resetUrl)}" style="color:${brand.pinkText}">${escapeHtml(resetUrl)}</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${brand.border};font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table>
<p style="margin:16px 0 0;font-family:${FONT_STACK};font-size:13px;line-height:20px;color:${brand.muted}">Si no pediste este cambio, ignora este correo: tu contraseña actual sigue funcionando. Por tu seguridad, nunca te pediremos tu contraseña por correo ni por teléfono.</p>`;

  const { html, inlineImages } = await renderBrandLayout({ preheader, bodyHtml });
  return { to, subject: "Restablece tu contraseña de El Rebusque", text, html, inlineImages };
}
