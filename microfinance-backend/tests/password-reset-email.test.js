const mockSend = jest.fn();

jest.mock('@aws-sdk/client-sesv2', () => ({
  SESv2Client: jest.fn(() => ({ send: mockSend })),
  SendEmailCommand: jest.fn((input) => ({ input }))
}));

const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');
const { assertEmailConfiguration, sendPasswordResetEmail } = require('../services/passwordResetEmailService');

describe('password reset email service', () => {
  const savedEnvironment = {
    awsRegion: process.env.AWS_REGION,
    sender: process.env.SES_FROM_EMAIL,
    resetUrl: process.env.PASSWORD_RESET_URL,
    clientUrl: process.env.CLIENT_URL,
    nodeEnv: process.env.NODE_ENV
  };

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.AWS_REGION;
    delete process.env.SES_FROM_EMAIL;
    delete process.env.PASSWORD_RESET_URL;
    process.env.CLIENT_URL = 'https://app.example.test';
    process.env.NODE_ENV = 'test';
  });

  afterAll(() => {
    process.env.AWS_REGION = savedEnvironment.awsRegion;
    process.env.SES_FROM_EMAIL = savedEnvironment.sender;
    process.env.PASSWORD_RESET_URL = savedEnvironment.resetUrl;
    process.env.CLIENT_URL = savedEnvironment.clientUrl;
    process.env.NODE_ENV = savedEnvironment.nodeEnv;
  });

  test('fails explicitly when SES is not configured', () => {
    expect(assertEmailConfiguration).toThrow(expect.objectContaining({ status: 503 }));
  });

  test('requires an HTTPS reset page in production', () => {
    process.env.AWS_REGION = 'ap-southeast-1';
    process.env.SES_FROM_EMAIL = 'no-reply@example.test';
    process.env.PASSWORD_RESET_URL = 'http://app.example.test/login.html';
    process.env.NODE_ENV = 'production';

    expect(assertEmailConfiguration).toThrow(expect.objectContaining({ status: 503 }));
  });

  test('sends an SES message containing a one-time reset URL', async () => {
    process.env.AWS_REGION = 'ap-southeast-1';
    process.env.SES_FROM_EMAIL = 'no-reply@example.test';
    process.env.PASSWORD_RESET_URL = 'https://app.example.test/login.html?source=email';
    mockSend.mockResolvedValue({});

    await assertEmailConfiguration();
    await sendPasswordResetEmail('borrower@example.test', 'a'.repeat(64));

    expect(SESv2Client).toHaveBeenCalledWith({ region: 'ap-southeast-1' });
    expect(SendEmailCommand).toHaveBeenCalledTimes(1);
    const input = SendEmailCommand.mock.calls[0][0];
    expect(input.FromEmailAddress).toBe('no-reply@example.test');
    expect(input.Destination.ToAddresses).toEqual(['borrower@example.test']);
    expect(input.Content.Simple.Body.Text.Data).toContain('#resetToken=' + 'a'.repeat(64));
    expect(input.Content.Simple.Body.Html.Data).toContain('#resetToken=' + 'a'.repeat(64));
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  test('reports SES delivery failures as service unavailable', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    process.env.AWS_REGION = 'ap-southeast-1';
    process.env.SES_FROM_EMAIL = 'no-reply@example.test';
    mockSend.mockRejectedValue(new Error('SES rejected the message'));

    await expect(sendPasswordResetEmail('borrower@example.test', 'b'.repeat(64)))
      .rejects.toMatchObject({ status: 503, message: 'Password reset email could not be sent.' });
    expect(logError).toHaveBeenCalledTimes(1);
    logError.mockRestore();
  });
});
