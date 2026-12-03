import { createSign } from "node:crypto";

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const EXPIRY_MARGIN_MS = 60_000;

// Token de acceso de una cuenta de servicio con delegacion de dominio: se
// firma un JWT (RS256) con `sub` = buzon a suplantar y se canjea en Google.
// Se cachea hasta poco antes de expirar (~1 h), asi que en la practica es una
// llamada por hora y no una por correo.
export class ServiceAccountTokenProvider {
  private key: ServiceAccountKey | null = null;
  private cached: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly keyFile: string,
    private readonly subject: string,
    private readonly scope: string
  ) {}

  private async loadKey(): Promise<ServiceAccountKey> {
    if (this.key) return this.key;
    const parsed = JSON.parse(await Bun.file(this.keyFile).text()) as Partial<ServiceAccountKey>;
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error("El archivo de cuenta de servicio no tiene client_email/private_key");
    }
    this.key = { client_email: parsed.client_email, private_key: parsed.private_key };
    return this.key;
  }

  async getAccessToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return this.cached.token;

    const key = await this.loadKey();
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
      iss: key.client_email,
      sub: this.subject,
      scope: this.scope,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");

    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${unsigned}.${signature}`,
      }),
    });
    const body = (await response.json()) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    if (!response.ok || !body.access_token) {
      throw new Error(`Google rechazo el token (${response.status}): ${body.error ?? "desconocido"} ${body.error_description ?? ""}`.trim());
    }

    this.cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return body.access_token;
  }
}
