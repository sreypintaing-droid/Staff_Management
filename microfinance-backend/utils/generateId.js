const crypto = require('crypto');

function generateId(prefix) {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

module.exports = generateId;
