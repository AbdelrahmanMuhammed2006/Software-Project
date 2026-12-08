const nodemailer = require('nodemailer');

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

/**
 * Behavioral/Structural Pattern (Delegation): Interface for OTP delivery providers.
 */
class IOtpSender {
  // eslint-disable-next-line no-unused-vars
  async send(recipientEmail, recipientName, otp) {
    throw new Error('IOtpSender.send() must be implemented.');
  }
}

/**
 * Concrete Delegate sending formatted HTML OTP emails via SMTP/Nodemailer.
 */
class SmtpOtpSender extends IOtpSender {
  async send(recipientEmail, recipientName, otp) {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) {
      return { sent: false, reason: 'smtp_not_configured' };
    }

    const safeRecipientName = escapeHtml(recipientName);
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 587,
        secure: false,
        auth: { user, pass }
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM || 'no-reply@orvba.com',
        to: recipientEmail,
        subject: 'ORVBA Password Reset OTP',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; background: #f4f7f6;">
            <div style="max-width: 500px; margin: 0 auto; background: #ffffff; padding: 30px; border-radius: 10px;">
              <h2 style="color: #1e3c72; text-align: center;">Password Reset OTP</h2>
              <p>Hello <strong>${safeRecipientName}</strong>,</p>
              <p>Your 6-digit password reset OTP code is:</p>
              <div style="text-align: center; margin: 24px 0; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #f39c12;">
                ${otp}
              </div>
              <p style="color: #777777; font-size: 12px;">This code expires in 15 minutes.</p>
            </div>
          </div>
        `
      });

      return { sent: true };
    } catch (err) {
      return { sent: false, reason: err.message };
    }
  }
}

/**
 * Concrete Delegate used when SMTP is unconfigured in local development/test modes.
 */
class DemoOtpSender extends IOtpSender {
  async send() {
    return { sent: false, reason: 'smtp_not_configured' };
  }
}

/**
 * Delegator selecting and delegating OTP delivery to an IOtpSender instance.
 */
class OtpDeliveryService {
  #sender;

  constructor(sender = null) {
    this.#sender = sender;
  }

  setSender(sender) {
    if (!sender || typeof sender.send !== 'function') {
      throw new TypeError('Sender must implement async send(email, name, otp).');
    }
    this.#sender = sender;
  }

  getSender() {
    if (this.#sender) return this.#sender;
    return process.env.SMTP_USER && process.env.SMTP_PASS
      ? new SmtpOtpSender()
      : new DemoOtpSender();
  }

  async dispatchOtp(recipientEmail, recipientName, otp) {
    return this.getSender().send(recipientEmail, recipientName, otp);
  }
}

module.exports = {
  IOtpSender,
  SmtpOtpSender,
  DemoOtpSender,
  OtpDeliveryService
};
