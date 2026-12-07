function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      const error = new Error('Authentication is required.');
      error.status = 401;
      return next(error);
    }
    if (!roles.includes(req.user.role)) {
      const error = new Error('You do not have permission to perform this action.');
      error.status = 403;
      return next(error);
    }
    return next();
  };
}

function branchFilter(user, field = 'branchId') {
  if (user.role === 'admin') return {};
  return { [field]: user.branchId || null };
}

function recordFilter(user, ownerFields = [], branchField = 'branchId') {
  const filter = branchFilter(user, branchField);
  if (user.role === 'loan_officer' && ownerFields.length) {
    filter.$and = [{
      $or: ownerFields.map((field) => ({ [field]: user._id }))
    }];
  }
  return filter;
}

function assertBranchAccess(user, record, field = 'branchId') {
  if (user.role !== 'admin' && (record[field] || null) !== (user.branchId || null)) {
    const error = new Error('The requested record is not available in your branch.');
    error.status = 404;
    throw error;
  }
}

function assertRecordAccess(user, record, ownerFields = [], branchField = 'branchId') {
  assertBranchAccess(user, record, branchField);
  if (user.role === 'loan_officer' && ownerFields.length
      && !ownerFields.some((field) => String(record[field] || '') === String(user._id))) {
    const error = new Error('The requested record is not available.');
    error.status = 404;
    throw error;
  }
}

module.exports = { authorize, branchFilter, recordFilter, assertBranchAccess, assertRecordAccess };
