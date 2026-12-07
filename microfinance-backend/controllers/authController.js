const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/responseHandler');
const { recordActivity, recordFailedActivity } = require('../services/auditService');
const PasswordResetToken = require('../models/PasswordResetToken');
const { assertEmailConfiguration, sendPasswordResetEmail } = require('../services/passwordResetEmailService');
const crypto = require('crypto');

function issueToken(user) {
  return jwt.sign({ sub: user.id, ver: user.tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    algorithm: 'HS256'
  });
}

function setAuthCookie(res, token) {
  const decoded = jwt.decode(token);
  res.cookie('mf_access_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
    expires: new Date(decoded.exp * 1000)
  });
}

function setCsrfCookie(res, token, expiresAt) {
  res.cookie('mf_csrf_token', token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    expires: expiresAt
  });
}

function clearAuthCookie(res) {
  res.clearCookie('mf_access_token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api'
  });
  res.clearCookie('mf_csrf_token', {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  });
}

function publicUser(user) {
  return {
    id: user.userId,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: user.role,
    branchId: user.branchId,
    isActive: user.isActive
  };
}

const login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || req.body.username || '').trim().toLowerCase();
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select('+password +tokenVersion');
  if (!user || !user.isActive || !(await user.verifyPassword(String(req.body.password || '')))) {
    await recordFailedActivity({
      username: identifier,
      user: user || null,
      module: 'auth',
      description: 'Login attempt rejected.',
      ipAddress: req.ip
    });
    const error = new Error('Invalid credentials.');
    error.status = 401;
    throw error;
  }
  user.lastLogin = new Date();
  await user.save();
  const token = issueToken(user);
  await recordActivity({ user, action: 'login', module: 'auth', recordId: user.userId, description: 'User signed in.', ipAddress: req.ip });
  setAuthCookie(res, token);
  setCsrfCookie(res, crypto.randomBytes(32).toString('hex'), new Date(jwt.decode(token).exp * 1000));
  return success(res, 'Login successful.', { user: publicUser(user) });
});

const logout = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  clearAuthCookie(res);
  await recordActivity({ user: req.user, action: 'logout', module: 'auth', recordId: req.user.userId, description: 'User signed out.', ipAddress: req.ip });
  return success(res, 'Logout successful.', {});
});

const me = asyncHandler(async (req, res) => success(res, 'Current user retrieved.', { user: publicUser(req.user) }));

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password +tokenVersion');
  if (!user || !(await user.verifyPassword(String(req.body.currentPassword || '')))) {
    const error = new Error('Current password is incorrect.');
    error.status = 400;
    throw error;
  }
  user.password = req.body.newPassword;
  user.passwordChangedAt = new Date();
  user.tokenVersion += 1;
  await user.save();
  const token = issueToken(user);
  setAuthCookie(res, token);
  setCsrfCookie(res, crypto.randomBytes(32).toString('hex'), new Date(jwt.decode(token).exp * 1000));
  await recordActivity({ user, action: 'change_password', module: 'auth', recordId: user.userId, description: 'User changed their password.', ipAddress: req.ip });
  return success(res, 'Password changed successfully.', { user: publicUser(user) });
});

const forgotPassword = asyncHandler(async (req, res) => {
  assertEmailConfiguration();
  const user = await User.findOne({ email: req.body.email });
  if (user && user.isActive) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null });
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000)
    });
    try {
      await sendPasswordResetEmail(user.email, token);
    } catch (error) {
      await PasswordResetToken.deleteOne({ tokenHash });
      throw error;
    }
    await recordActivity({
      user,
      action: 'request_password_reset',
      module: 'auth',
      recordId: user.userId,
      description: 'Requested a password reset email.',
      ipAddress: req.ip
    });
  }
  return success(res, 'If the account is active, password reset instructions have been sent to its email address.', {});
});

const resetPassword = asyncHandler(async (req, res) => {
  const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const reset = await PasswordResetToken.findOneAndUpdate(
    { tokenHash, usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: true }
  );
  if (!reset) {
    const error = new Error('The password reset link is invalid or expired.');
    error.status = 400;
    throw error;
  }
  const user = await User.findById(reset.userId).select('+tokenVersion');
  if (!user || !user.isActive) {
    const error = new Error('The password reset link is invalid or expired.');
    error.status = 400;
    throw error;
  }
  user.password = req.body.newPassword;
  user.passwordChangedAt = new Date();
  user.tokenVersion += 1;
  await user.save();
  await PasswordResetToken.deleteMany({ userId: user._id });
  clearAuthCookie(res);
  await recordActivity({
    user,
    action: 'reset_password',
    module: 'auth',
    recordId: user.userId,
    description: 'Password was reset using a one-time email link.',
    ipAddress: req.ip
  });
  return success(res, 'Password reset successfully. Please sign in with the new password.', {});
});

module.exports = { login, logout, me, changePassword, forgotPassword, resetPassword };
