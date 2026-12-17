import nodemailer from 'nodemailer';
import { env } from '../config/env';

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string
): Promise<{ delivered: boolean; devToken?: string }> {
  if (env.smtpHost && env.smtpUser && env.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });

    await transporter.sendMail({
      from: env.smtpFrom,
      to: email,
      subject: 'GwangLab Password Reset',
      text: `Use this single-use reset code within 15 minutes to reset your GwangLab password:\n\n${resetToken}\n\nIf you did not request this, you can safely ignore this email.`,
    });

    return { delivered: true };
  }

  console.log(`[DEV] Password reset token for ${email}: ${resetToken}`);
  return {
    delivered: false,
    devToken: env.nodeEnv === 'development' ? resetToken : undefined,
  };
}
