/**
 * Laravel's $request->session()->regenerate() keeps the session data and only rotates the id.
 * express-session's regenerate() wipes data, so we copy it across (prevents session fixation
 * while preserving the cart – identical behaviour to Project A's AuthController::login).
 */
export function regenerateKeep(req) {
  const data = { ...req.session };
  delete data.cookie;
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      Object.assign(req.session, data);
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

export function destroySession(req) {
  return new Promise((resolve) => req.session.destroy(() => resolve()));
}
