const nodemailer = require('nodemailer');

/**
 * Create and return a Nodemailer transporter from environment variables
 * @returns {nodemailer.Transporter}
 */
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT, 10) || 587,
    secure: parseInt(process.env.EMAIL_PORT, 10) === 465,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });
};

/**
 * Send a password reset email to the user.
 * In development without EMAIL_HOST set, logs the reset URL to console instead.
 *
 * @param {string} to - Recipient email address
 * @param {string} resetUrl - Full reset URL including the token
 * @param {string} name - Recipient's display name
 */
const sendPasswordResetEmail = async (to, resetUrl, name) => {
  if (!process.env.EMAIL_HOST) {
    console.log('--------------------------------------------------');
    console.log('[DEV MODE] Password reset email would have been sent');
    console.log(`To: ${to}`);
    console.log(`Name: ${name}`);
    console.log(`Reset URL: ${resetUrl}`);
    console.log('--------------------------------------------------');
    return;
  }

  const transporter = createTransporter();

  const htmlBody = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Password Reset</title>
      <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
        .header { background-color: #4F46E5; padding: 32px; text-align: center; }
        .header h1 { color: #ffffff; margin: 0; font-size: 24px; }
        .body { padding: 32px; }
        .body p { color: #374151; font-size: 16px; line-height: 1.6; }
        .btn-container { text-align: center; margin: 32px 0; }
        .btn { display: inline-block; padding: 14px 32px; background-color: #4F46E5; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold; }
        .footer { padding: 24px 32px; background-color: #F9FAFB; text-align: center; }
        .footer p { color: #6B7280; font-size: 13px; margin: 0; }
        .warning { margin-top: 16px; padding: 12px 16px; background-color: #FEF3C7; border-left: 4px solid #F59E0B; border-radius: 4px; }
        .warning p { color: #92400E; font-size: 14px; margin: 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Accounting Software</h1>
        </div>
        <div class="body">
          <p>Hi <strong>${name}</strong>,</p>
          <p>We received a request to reset the password for your account. Click the button below to choose a new password.</p>
          <div class="btn-container">
            <a href="${resetUrl}" class="btn">Reset My Password</a>
          </div>
          <div class="warning">
            <p>⚠️ This link is valid for <strong>1 hour</strong> only. If you did not request a password reset, please ignore this email — your account is safe.</p>
          </div>
          <p>If the button above doesn't work, copy and paste the following link into your browser:</p>
          <p style="word-break: break-all; color: #4F46E5;">${resetUrl}</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} Accounting Software. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const mailOptions = {
    from: process.env.EMAIL_FROM || `"Accounting Software" <no-reply@accounting.app>`,
    to,
    subject: 'Password Reset Request',
    html: htmlBody,
    text: `Hi ${name},\n\nWe received a request to reset your password. Visit the link below (valid for 1 hour):\n\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Send a secure employee invitation email (valid for 24 hours).
 * Returns { emailSent, deliveryStatus, message } clearly when SMTP is not configured.
 */
const sendInvitationEmail = async (to, inviteUrl, name, roleLabel = 'Staff') => {
  if (!process.env.EMAIL_HOST) {
    console.log('--------------------------------------------------');
    console.log('[DEV MODE] Employee invitation prepared (SMTP not configured)');
    console.log(`To: ${to}`);
    console.log(`Name: ${name} | Role: ${roleLabel}`);
    console.log('--------------------------------------------------');
    return {
      emailSent: false,
      deliveryStatus: 'not_configured',
      message: 'SMTP email credentials are not configured; invitation token generated and ready for integration.',
    };
  }

  const transporter = createTransporter();
  const mailOptions = {
    from: process.env.EMAIL_FROM || `"AccuBooks ERP" <no-reply@accounting.app>`,
    to,
    subject: `You're invited to AccuBooks ERP (${roleLabel})`,
    html: `<p>Hi <strong>${name}</strong>,</p>
      <p>You have been invited to join AccuBooks ERP with the role <strong>${roleLabel}</strong>.</p>
      <p><a href="${inviteUrl}">Accept Invitation &amp; Set Password</a> (expires in 24 hours).</p>`,
    text: `Hi ${name},\n\nYou have been invited to AccuBooks ERP (${roleLabel}). Visit the link below within 24 hours to activate your account:\n\n${inviteUrl}`,
  };

  await transporter.sendMail(mailOptions);
  return {
    emailSent: true,
    deliveryStatus: 'sent',
    message: `Invitation email sent to ${to}.`,
  };
};

module.exports = {
  createTransporter,
  sendPasswordResetEmail,
  sendInvitationEmail,
};
