const {
  recordFilter,
  assertRecordAccess
} = require('../middleware/roleMiddleware');
const csrfProtection = require('../middleware/csrfMiddleware');

describe('record access scopes', () => {
  function capturedError(callback) {
    try {
      callback();
    } catch (error) {
      return error;
    }
    return null;
  }

  test('loan officers are filtered by branch and owner without replacing other query conditions', () => {
    const filter = recordFilter({ role: 'loan_officer', _id: 'officer-a', branchId: 'branch-a' }, ['createdBy', 'assignedTo']);
    filter.status = 'active';

    expect(filter.branchId).toBe('branch-a');
    expect(filter.status).toBe('active');
    expect(filter.$and[0].$or).toEqual([
      { createdBy: 'officer-a' },
      { assignedTo: 'officer-a' }
    ]);
  });

  test('branch managers are branch-scoped and admins are system-wide', () => {
    expect(recordFilter({ role: 'branch_manager', branchId: 'branch-a' })).toEqual({ branchId: 'branch-a' });
    expect(recordFilter({ role: 'admin', branchId: null }, ['assignedTo'])).toEqual({});
  });

  test('a loan officer cannot pass an owner or branch check by addressing a record directly', () => {
    const officer = { role: 'loan_officer', _id: 'officer-a', branchId: 'branch-a' };
    expect(capturedError(() => assertRecordAccess(officer, {
      branchId: 'branch-a',
      assignedTo: 'officer-b',
      officer: 'officer-b'
    }, ['assignedTo', 'officer']))).toMatchObject({ status: 404 });
    expect(capturedError(() => assertRecordAccess(officer, {
      branchId: 'branch-b',
      assignedTo: 'officer-a'
    }, ['assignedTo']))).toMatchObject({ status: 404 });
  });
});

describe('CSRF protection', () => {
  function invoke(middleware, req) {
    const next = jest.fn();
    middleware(req, {}, next);
    return next;
  }

  test('rejects cookie-authenticated writes without a matching CSRF token', () => {
    const next = invoke(csrfProtection(['http://localhost:5501']), {
      method: 'POST',
      cookies: { mf_access_token: 'jwt', mf_csrf_token: 'expected' },
      get: (name) => name.toLowerCase() === 'origin' ? 'http://localhost:5501' : undefined
    });

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });

  test('rejects requests from an untrusted browser origin', () => {
    const next = invoke(csrfProtection(['http://localhost:5501']), {
      method: 'POST',
      cookies: {},
      get: (name) => name.toLowerCase() === 'origin' ? 'https://attacker.example' : undefined
    });

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });

  test('requires an origin for production cookie login writes', () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const next = invoke(csrfProtection(['https://app.example.test']), {
      method: 'POST',
      cookies: {},
      get: () => undefined
    });
    process.env.NODE_ENV = previousEnvironment;

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });

  test('allows matching origin and double-submit token', () => {
    const next = invoke(csrfProtection(['http://localhost:5501']), {
      method: 'POST',
      cookies: { mf_access_token: 'jwt', mf_csrf_token: 'expected' },
      get: (name) => ({
        origin: 'http://localhost:5501',
        'x-csrf-token': 'expected'
      })[name.toLowerCase()]
    });

    expect(next).toHaveBeenCalledWith();
  });
});
