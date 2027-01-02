import nodemailer from "nodemailer";
import { MailtrapTransport } from "mailtrap";
import { env } from "../env";
import { logger } from "../logger";

export interface MailContent {
  body: {
    name: string;
    intro: string;
    heading?: string;
    preferencesUrl?: string;
    unsubscribeUrl?: string;
    action?: {
      instructions: string;
      button: {
        text: string;
        link: string;
        color?: string;
      };
    };
    outro?: string;
  };
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function renderEmail(content: MailContent): { text: string; html: string } {
  const { name, intro, action, outro } = content.body;
  const link = action?.button.link;
  if (action && (!link || !URL.canParse(link) || !["https:", "http:"].includes(new URL(link).protocol))) {
    throw new Error("Invalid email action URL");
  }
  const { heading, preferencesUrl, unsubscribeUrl } = content.body;
  const footer = [[preferencesUrl, "Manage notifications"], [unsubscribeUrl, "Unsubscribe from wellness emails"]]
    .map(([url, label]) => {
      if (!url) return "";
      if (!URL.canParse(url) || !["https:", "http:"].includes(new URL(url).protocol)) {
        throw new Error("Invalid email action URL");
      }
      return `<a href="${escapeHtml(url)}" style="color:#075e50">${label}</a>`;
    }).filter(Boolean).join(" &nbsp; · &nbsp; ");
  const href = escapeHtml(link ?? "");
  const color = action?.button.color;
  const buttonHtml = action?.button
    ? `<div style="margin: 24px 0;">
        <a href="${href}" style="background-color: ${
        color && /^#[\da-f]{6}$/i.test(color) ? color : "#076453"
      }; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          ${escapeHtml(action.button.text)}
        </a>
       </div>
       <p style="font-size: 13px; color: #526463; overflow-wrap:anywhere; word-break:break-all;">Or copy this link: <a href="${href}">${
        href
      }</a></p>`
    : "";

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
      <body style="margin:0; background:#edf3f0; color:#142c29; font:16px/1.55 Arial,sans-serif">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td align="center" style="padding:24px 12px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;text-align:left">
              <tr><td style="padding:20px 24px;background:#103830;color:#b7f7ce;border-radius:16px 16px 0 0;font-size:20px;font-weight:bold">Fit-PRO</td></tr>
              <tr><td style="padding:24px">
                <h1 style="font-size:24px;line-height:1.25;margin:0 0 20px">${escapeHtml(heading || action?.button.text || "Your update")}</h1>
                <p>Hi ${escapeHtml(name)},</p>
                ${intro.split("\n").map(line => `<p style="margin:10px 0">${escapeHtml(line)}</p>`).join("")}
                ${action ? `<p>${escapeHtml(action.instructions)}</p>` : ""}
                ${buttonHtml}
              </td></tr>
              <tr><td style="padding:18px 24px;border-top:1px solid #deebe6;font-size:13px;color:#455c56">
                ${footer || escapeHtml(outro || "")}
                <p>&copy; ${new Date().getFullYear()} Fit-PRO</p>
              </td></tr>
            </table>
          </td></tr>
        </table>
      </body>
    </html>
  `;

  const text = `
Fit-PRO

Hi ${name},

${intro}

${action ? `${action.instructions}\n${action.button.text}: ${action.button.link}` : ""}

${outro || ""}

(c) ${new Date().getFullYear()} Fit-PRO
  `.trim();

  return { text, html };
}

export const emailVerificationTemplate = (username: string, verificationLink: string): MailContent => {
  return {
    body: {
      name: username,
      intro: "Welcome to Fit-PRO! We're excited to have you on board.",
      action: {
        instructions: "To get started, please verify your email address by clicking the button below:",
        button: {
          text: "Verify Your Email Address",
          link: verificationLink,
          color: "#076453",
        },
      },
      outro: "Need help or have questions? Just reply to this email and our team will get back to you as soon as possible.",
    },
  };
};

export const passwordResetTemplate = (username: string, resetLink: string): MailContent => {
  return {
    body: {
      name: username,
      intro: "You have requested to reset your password for your Fit-PRO account.",
      action: {
        instructions: "To reset your password, please click the button below:",
        button: {
          text: "Reset Your Password",
          link: resetLink,
          color: "#FF4136",
        },
      },
      outro: "If you did not request a password reset, please ignore this email or contact support if you have questions.",
    },
  };
};

export const wellnessEmailTemplate = (
  username: string,
  title: string,
  message: string,
  actionUrl: string,
  preferencesUrl: string,
  unsubscribeUrl?: string
): MailContent => {
  const outroText = unsubscribeUrl
    ? `You are receiving this wellness nudge because you enabled Fit-PRO wellness emails. You can adjust your notification preferences (${preferencesUrl}) or unsubscribe from wellness emails with one click: ${unsubscribeUrl}`
    : `You are receiving this wellness nudge because you enabled Fit-PRO wellness emails. You can adjust your reminders or unsubscribe at any time: ${preferencesUrl}`;

  return {
    body: {
      name: username,
      intro: message,
      heading: title,
      preferencesUrl,
      unsubscribeUrl,
      action: {
        instructions: "Head over to Fit-PRO to view your progress:",
        button: {
          text: actionUrl.endsWith("/dashboard") ? "Review my progress" : "Open Fit-PRO",
          link: actionUrl,
          color: "#4F46E5",
        },
      },
      outro: outroText,
    },
  };
};

export interface SendEmailOptions {
  email: string;
  subject: string;
  mailgenContent: MailContent;
  stream?: "transactional" | "bulk";
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
}

/**
 * Delivers an email through Mailtrap's API transport (or mock simulation in dev/test).
 * All account verification, password resets, and wellness notifications are strictly Transactional.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const { text: emailText, html: emailHtml } = renderEmail(options.mailgenContent);

  const isMock = env.EMAIL_PROVIDER === "mock";

  if (isMock) {
    const mockMessageId = `mock-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    logger.info("Mock email simulated", { event: "email.mock" });
    return {
      success: true,
      messageId: mockMessageId,
      simulated: true,
    };
  }

  if (!env.MAILTRAP_API_TOKEN) {
    throw new Error("Missing MAILTRAP_API_TOKEN for Mailtrap API delivery");
  }

  const isBulk = options.stream === "bulk";
  const transporter = nodemailer.createTransport(
    MailtrapTransport({
      token: env.MAILTRAP_API_TOKEN,
      bulk: isBulk,
    })
  );

  const mailOptions = {
    from: env.EMAIL_FROM,
    to: options.email,
    subject: options.subject,
    text: emailText,
    html: emailHtml,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    let messageId: string | undefined;
    if ("message_ids" in info && Array.isArray(info.message_ids) && info.message_ids.length > 0) {
      messageId = info.message_ids[0];
    } else if ("messageId" in (info as Record<string, unknown>) && typeof (info as Record<string, unknown>).messageId === "string") {
      messageId = (info as Record<string, unknown>).messageId as string;
    } else {
      messageId = `mt-${Date.now()}`;
    }
    logger.info("Email dispatched via Mailtrap", {
      messageId,
      stream: isBulk ? "bulk" : "transactional",
    });
    return {
      success: true,
      messageId,
      simulated: false,
    };
  } catch (error: unknown) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    // This text can reach the outbox and BullMQ. Keep only a diagnostic class.
    const sanitizedMsg = rawMsg.includes(env.MAILTRAP_API_TOKEN)
      ? "[REDACTED_TOKEN]"
      : rawMsg.match(/\b(?:[45]\d\d|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND)\b/)?.[0] ?? "provider error";

    logger.error("Mailtrap delivery failed", {
      error: sanitizedMsg,
      stream: isBulk ? "bulk" : "transactional",
    });
    throw new Error(`Failed to deliver email via Mailtrap API: ${sanitizedMsg}`);
  }
}
