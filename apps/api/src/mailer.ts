// Technical e-mail (D-73): OCS sends sign-in codes and registration or access links by itself, and nothing else. This
// file is the only sender: it takes a kind, an address and a link, never free text, so no client message can leave
// through it (CLAUDE.md §3 rule 4). A failure is logged without the address or the link and never undoes the command.
import nodemailer from 'nodemailer';

export type LinkMail = 'invitation' | 'reset';
export interface Mailer {
  /** True once the mail server has accepted the message. */
  sendLink(kind: LinkMail, to: string, link: string, expiresAt: Date): Promise<boolean>;
}
export interface Message {
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

const texts: Record<LinkMail, { subject: string; en: string; zh: string }> = {
  invitation: {
    subject: 'Your OCS invitation / OCS 邀请',
    en: 'You are invited to OCS, the Vionvision delivery platform. Open this link to set up your account:',
    zh: '您已受邀使用 Vionvision 交付平台 OCS。请打开以下链接设置账户：',
  },
  reset: {
    subject: 'Your OCS access link / OCS 访问链接',
    en: 'An OCS admin reset your access. Open this link to set a new password and two-step sign-in:',
    zh: 'OCS 管理员已重置您的访问权限。请打开以下链接设置新密码和双重验证：',
  },
};

export function linkMessage(
  kind: LinkMail,
  from: string,
  to: string,
  link: string,
  expiresAt: Date,
): Message {
  const { subject, en, zh } = texts[kind];
  const until = `${expiresAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  const text = [
    en,
    zh,
    '',
    link,
    '',
    `It works once, until ${until}. Do not forward it. If you did not expect it, ignore this e-mail.`,
    `链接仅可使用一次，有效期至 ${until}。请勿转发。如非您本人预期，请忽略此邮件。`,
  ].join('\n');
  return { from, to, subject, text };
}

export function createMailer(from: string, send: (message: Message) => Promise<unknown>): Mailer {
  return {
    sendLink: async (kind, to, link, expiresAt) => {
      try {
        await send(linkMessage(kind, from, to, link, expiresAt));
        return true;
      } catch (err) {
        const code = (err as { code?: unknown } | null)?.code;
        console.error(
          JSON.stringify({
            level: 'error',
            msg: 'mail not sent',
            kind,
            code: typeof code === 'string' ? code : null,
          }),
        );
        return false;
      }
    },
  };
}

/** The mail account of the deployment (OCS_SMTP_*); undefined when it is not set up. Always over TLS. */
export function smtpMailer(env: Record<string, string | undefined>): Mailer | undefined {
  // An empty line in .env means "not set".
  const value = (name: string) => (env[name] === '' ? undefined : env[name]);
  const host = value('OCS_SMTP_HOST');
  const user = value('OCS_SMTP_USER');
  const pass = value('OCS_SMTP_PASSWORD');
  if (!host || !user || !pass) return undefined;
  const port = Number(value('OCS_SMTP_PORT') ?? '465');
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return createMailer(value('OCS_MAIL_FROM') ?? user, (message) => transport.sendMail(message));
}
