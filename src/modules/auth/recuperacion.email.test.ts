import { describe, expect, test } from "bun:test";
import { buildPasswordResetEmail } from "./recuperacion.email.js";

const base = { to: "persona@example.com", resetUrl: "https://x.cl/restablecer?token=abc", ttlMinutes: 60 };

describe("buildPasswordResetEmail", () => {
  test("incluye enlace, vigencia y saludo con nombre", async () => {
    const mail = await buildPasswordResetEmail({ ...base, nombre: "María" });
    expect(mail.to).toBe("persona@example.com");
    expect(mail.subject).toBe("Restablece tu contraseña de El Rebusque");
    expect(mail.text).toContain("Hola María,");
    expect(mail.text).toContain(base.resetUrl);
    expect(mail.text).toContain("1 hora");
    expect(mail.html).toContain(`href="${base.resetUrl}"`);
    expect(mail.html).toContain("vence en 1 hora");
  });

  test("lleva la identidad de marca: logo inline, magenta, navy y pie de contacto", async () => {
    const mail = await buildPasswordResetEmail({ ...base, nombre: "María" });
    expect(mail.html).toContain('src="cid:logo-elrebusque"');
    expect(mail.html).toContain("#FF0066");
    expect(mail.html).toContain("#0A0A3E");
    expect(mail.html).toContain("contacto@elrebusque.cl");
    const logo = mail.inlineImages?.find((i) => i.cid === "logo-elrebusque");
    expect(logo?.contentType).toBe("image/png");
    // firma PNG
    expect(logo?.data.subarray(0, 4).toString("hex")).toBe("89504e47");
  });

  test("expresa la vigencia en minutos cuando no es hora entera", async () => {
    const mail = await buildPasswordResetEmail({ ...base, nombre: null, ttlMinutes: 45 });
    expect(mail.text).toContain("45 minutos");
  });

  test("sin nombre usa un saludo neutro", async () => {
    expect((await buildPasswordResetEmail({ ...base, nombre: null })).text).toContain("Hola,");
  });

  test("escapa HTML en el nombre y en la URL", async () => {
    const mail = await buildPasswordResetEmail({
      ...base,
      nombre: '<script>alert("x")</script>',
      resetUrl: 'https://x.cl/r?token=a"><img src=x>',
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain('"><img src=x>');
    expect(mail.html).toContain("&lt;script&gt;");
  });
});
