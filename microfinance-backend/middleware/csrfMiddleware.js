const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function csrfProtection(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    if (!unsafeMethods.has(req.method)) return next();

    const origin = req.get('origin');
    const referer = req.get('referer');
    let requestOrigin = origin;
    if (!requestOrigin && referer) {
      try {
        requestOrigin = new URL(referer).origin;
      } catch (_error) {
        requestOrigin = '';
      }
    }

    if (requestOrigin && !allowed.has(requestOrigin)) {
      const error = new Error('Request origin is not allowed.');
      error.status = 403;
      return next(error);
    }

    const bearerAuth = String(req.get('authorization') || '').startsWith('Bearer ');
    if (!requestOrigin && process.env.NODE_ENV === 'production' && !bearerAuth) {
      const error = new Error('A trusted request origin is required.');
      error.status = 403;
      return next(error);
    }

    if (req.cookies && req.cookies.mf_access_token) {
      const cookieToken = req.cookies.mf_csrf_token;
      const headerToken = req.get('x-csrf-token');
      if (!cookieToken || !headerToken || cookieToken !== headerToken) {
        const error = new Error('CSRF token is missing or invalid.');
        error.status = 403;
        return next(error);
      }
    }

    return next();
  };
}

module.exports = csrfProtection;
