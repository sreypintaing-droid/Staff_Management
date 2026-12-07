const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');

let client;

function assertEmailConfiguration() {
  if (!process.env.AWS_REGION || !process.env.SES_FROM_EMAIL) {
    const error = new Error('Password reset email is not configured.');
    error.status = 503;
    throw error;
  }
  try {
    const url = new URL(process.env.PASSWORD_RESET_URL
      || `${String(process.env.CLIENT_URL || 'http://localhost:5501').split(',')[0].replace(/\/$/, '')}/login.html`);
    if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw new Error('HTTPS is required.');
  } catch (_error) {
    const error = new Error('Password reset email is not configured.');
    error.status = 503;
    throw error;
  }
}

function resetUrl(token) {
  const configuredUrl = process.env.PASSWORD_RESET_URL
    || `${String(process.env.CLIENT_URL || 'http://localhost:5501').split(',')[0].replace(/\/$/, '')}/login.html`;
  const url = new URL(configuredUrl);
  url.hash = new URLSearchParams({ resetToken: token }).toString();
  return url.href;
}

async function sendPasswordResetEmail(email, token) {
  assertEmailConfiguration();
  if (!client) client = new SESv2Client({ region: process.env.AWS_REGION });
  const link = resetUrl(token);
  const htmlLink = link.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  try {
    await client.send(new SendEmailCommand({
      FromEmailAddress: process.env.SES_FROM_EMAIL,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Data: 'Reset your Microfinance account password', Charset: 'UTF-8' },
          Body: {
            Text: {
              Data: `Use this one-time link to reset your password. It expires in 30 minutes:\n${link}\n\nIf you did not request this, ignore this email.`,
              Charset: 'UTF-8'
            },
            Html: {
              Data: `<p>Use this one-time link to reset your password. It expires in 30 minutes:</p><p><a href="${htmlLink}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`,
              Charset: 'UTF-8'
            }
          }
        }
      }
    }));
  } catch (error) {
    console.error('SES password reset delivery failed.', {
      name: error.name,
      message: error.message
    });
    const deliveryError = new Error('Password reset email could not be sent.');
    deliveryError.status = 503;
    throw deliveryError;
  }
}

module.exports = { assertEmailConfiguration, sendPasswordResetEmail };
