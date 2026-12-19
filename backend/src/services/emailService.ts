import nodemailer from 'nodemailer';
import { getEnv } from '../config/env';

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string
): Promise<{ delivered: boolean; devToken?: string }> {
  const cfg = getEnv();

  if (cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpPort === 465,
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPass,
      },
    });

    await transporter.sendMail({
      from: cfg.smtpFrom,
      to: email,
      subject: 'GwangLab Password Reset',
      text: `Use this single-use reset code within 15 minutes to reset your GwangLab password:\n\n${resetToken}\n\nIf you did not request this, you can safely ignore this email.`,
    });

    return { delivered: true };
  }

  const allowDevEcho = cfg.nodeEnv === 'development' && cfg.allowDevResetCode;
  if (allowDevEcho) {
    console.log(`[DEV] Password reset code generated for ${email} (ALLOW_DEV_RESET_CODE=true)`);
    return {
      delivered: false,
      devToken: resetToken,
    };
  }

  console.warn('[Email] SMTP is not configured; password reset email was not delivered.');
  return { delivered: false };
}
