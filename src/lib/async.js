export const asyncHandler = (fn) => (req, res, next) => {
  if (typeof fn !== 'function') {
    return next(new TypeError('asyncHandler: provided handler must be a function'));
  }

  Promise.resolve(fn(req, res, next)).catch((err) => {
    if (res.headersSent) {
      return next(err);
    }
    next(err);
  });
};
