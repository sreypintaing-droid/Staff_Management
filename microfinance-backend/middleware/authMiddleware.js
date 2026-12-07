const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Branch = require('../models/Branch');

function getToken(req) {
  const authorization = req.get('authorization') || '';
  if (authorization.startsWith('Bearer ')) return authorization.slice(7);
  return req.cookies && req.cookies.mf_access_token;
}

async function authenticate(req, res, next) {
  try {
    const token = getToken(req);
    if (!token) {
      const error = new Error('Authentication is required.');
      error.status = 401;
      throw error;
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.sub).select('+tokenVersion');
    if (!user || !user.isActive || user.tokenVersion !== decoded.ver) {
      const error = new Error('Authentication is invalid or the account is inactive.');
      error.status = 401;
      throw error;
    }
    if (user.role !== 'admin') {
      const branch = await Branch.findOne({ branchId: user.branchId, status: 'active' }).select('_id');
      if (!branch) {
        const error = new Error('The assigned branch is inactive or unavailable.');
        error.status = 403;
        throw error;
      }
    }
    req.user = user;
    return next();
  } catch (error) {
    if (!error.status) error.status = 401;
    return next(error);
  }
}

module.exports = { authenticate };
