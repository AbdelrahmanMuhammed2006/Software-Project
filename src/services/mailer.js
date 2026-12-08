const {
  IOtpSender,
  SmtpOtpSender,
  DemoOtpSender,
  OtpDeliveryService
} = require('../patterns/OtpDeliveryService');

const otpService = new OtpDeliveryService();

async function sendOtpEmail(recipientEmail, recipientName, otp) {
  return otpService.dispatchOtp(recipientEmail, recipientName, otp);
}

module.exports = {
  IOtpSender,
  SmtpOtpSender,
  DemoOtpSender,
  OtpDeliveryService,
  sendOtpEmail
};
