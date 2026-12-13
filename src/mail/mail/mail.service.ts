import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
@Injectable()
export class MailService {
     private readonly logger = new Logger(MailService.name)
  /** Null when RESEND_API_KEY is unset: `new Resend()` throws without a key. */
  private readonly resend: Resend | null;
  private readonly from: string;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    this.resend = apiKey ? new Resend(apiKey) : null;
    this.from = process.env.MAIL_FROM ?? 'TaskHive <onboarding@resend.dev>';
  }

  async sendOtpEmail(to: string, otp: string): Promise<void> {
    if (!this.resend) {
      this.logger.warn('RESEND_API_KEY is not set: OTP email not sent');
      return;
    }

    try {
      const { error } = await this.resend.emails.send({
        from:    this.from,
        to,
        subject: 'Your TaskHive password reset code',
        text:    `Your password reset code is: ${otp}\n\nThis code expires in 5 minutes. Do not share it with anyone.`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:400px;margin:0 auto;padding:32px;background:#f9f9f9;border-radius:8px;">
            <p style="color:#444;">Use the code below to reset your TaskHive password:</p>
            <div style="font-size:36px;font-weight:700;letter-spacing:8px;color:#111;text-align:center;padding:16px;background:#fff;border-radius:6px;border:1px solid #ddd;">
              ${otp}
            </div>
            <p style="color:#888;font-size:12px;margin-top:16px;">This code expires in <strong>5 minutes</strong>. Do not share it with anyone.</p>
          </div>
        `,
      });

      if (error) {
        this.logger.error(`Resend rejected OTP email to ${to}: ${JSON.stringify(error)}`);
        throw new Error(error.message);
      }
    } catch (err) {
      this.logger.error(`Failed to send OTP email to ${to}: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }


}
