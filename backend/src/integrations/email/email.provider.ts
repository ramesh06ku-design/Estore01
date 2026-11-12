import { randomUUID } from 'node:crypto';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export type EmailTemplate = 'email_verification' | 'password_reset' | 'shop_member_invitation';
export interface EmailMessage {
  to: string;
  template: EmailTemplate;
  variables: Record<string, string>;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<{ messageId: string }>;
}

const developmentEmails: EmailMessage[] = [];

class DevelopmentEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<{ messageId: string }> {
    developmentEmails.push(structuredClone(message));
    const messageId = randomUUID();
    logger.info({ messageId, template: message.template }, 'Development email captured');
    return { messageId };
  }
}

class DisabledEmailProvider implements EmailProvider {
  async send(): Promise<{ messageId: string }> {
    throw new AppError(503, 'Email delivery is not configured', 'EMAIL_NOT_CONFIGURED');
  }
}

class HttpEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<{ messageId: string }> {
    const response = await fetch(env.EMAIL_HTTP_ENDPOINT!, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.EMAIL_HTTP_API_KEY!}` },
      body: JSON.stringify({ from: env.EMAIL_FROM, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new AppError(503, 'Email delivery failed', 'EMAIL_DELIVERY_FAILED');
    const payload: unknown = await response.json();
    const messageId = typeof payload === 'object' && payload !== null && 'messageId' in payload
      ? String(payload.messageId)
      : randomUUID();
    return { messageId };
  }
}

export const emailProvider: EmailProvider = env.EMAIL_PROVIDER === 'http'
  ? new HttpEmailProvider()
  : env.EMAIL_PROVIDER === 'development'
    ? new DevelopmentEmailProvider()
    : new DisabledEmailProvider();

export function getDevelopmentEmails(): readonly EmailMessage[] {
  return developmentEmails;
}

export function clearDevelopmentEmails(): void {
  developmentEmails.length = 0;
}
