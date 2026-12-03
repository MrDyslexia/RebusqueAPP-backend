import { env } from "../../config/env.js";
import { buildRawMessage, type MailMessage, type MailSender } from "./mime.js";
import { ServiceAccountTokenProvider } from "./google-auth.js";

export type { MailMessage } from "./mime.js";

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

export class GmailMailer implements Mailer {
  private readonly sender: MailSender;
  private readonly tokens: ServiceAccountTokenProvider;

  constructor(options: { keyFile: string; senderAddress: string; senderName: string }) {
    this.sender = { name: options.senderName, address: options.senderAddress };
    this.tokens = new ServiceAccountTokenProvider(options.keyFile, options.senderAddress, GMAIL_SEND_SCOPE);
  }

  async send(message: MailMessage): Promise<void> {
    const accessToken = await this.tokens.getAccessToken();
    const response = await fetch(GMAIL_SEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ raw: buildRawMessage(this.sender, message) }),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Gmail API respondio ${response.status}: ${detail}`);
    }
  }
}

// Desarrollo / sin credenciales: no envia nada. El cuerpo (que contiene el
// enlace con el token) solo se imprime fuera de produccion.
export class LogMailer implements Mailer {
  async send(message: MailMessage): Promise<void> {
    console.log(`[mailer:log] to=${message.to} subject="${message.subject}"`);
    if (env.NODE_ENV !== "production") console.log(message.text);
  }
}

export function createMailer(): Mailer {
  if (env.MAIL_PROVIDER === "gmail") {
    return new GmailMailer({
      keyFile: env.GMAIL_SERVICE_ACCOUNT_FILE!,
      senderAddress: env.MAIL_SENDER!,
      senderName: env.MAIL_FROM_NAME,
    });
  }
  if (env.NODE_ENV === "production") {
    console.warn("MAIL_PROVIDER=log en produccion: los correos NO se enviaran realmente");
  }
  return new LogMailer();
}

export const mailer: Mailer = createMailer();
