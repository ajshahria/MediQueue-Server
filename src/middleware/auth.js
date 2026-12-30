const { ObjectId } = require('mongodb');
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');
const { ApiError, forbidden } = require('../errors');

/** Checks login tokens against the public keys published by the client app. */
function createTokenVerifier(clientUri) {
  const keys = createRemoteJWKSet(new URL('/api/auth/jwks', clientUri));
  return async (token) => (await jwtVerify(token, keys)).payload;
}

function requireUser(verifyToken) {
  return async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    const denied = new ApiError(401, 'login_required', 'Please log in to continue.');
    if (scheme !== 'Bearer' || !token) throw denied;
    let payload;
    try {
      payload = await verifyToken(token);
    } catch {
      throw denied;
    }
    const id = payload.sub || payload.id;
    if (!id) throw denied;
    req.user = { id: String(id), name: payload.name || 'Student', image: payload.image || null };
    next();
  };
}

/** The role is read from the database on every request, never from the token or the browser. */
async function getRole(db, userId) {
  if (!ObjectId.isValid(userId)) return 'user';
  const user = await db.collection('user').findOne({ _id: new ObjectId(userId) }, { projection: { role: 1 } });
  return user?.role === 'admin' ? 'admin' : 'user';
}

const requireAdmin = (db) => async (req, res, next) => {
  if ((await getRole(db, req.user.id)) !== 'admin') throw forbidden();
  next();
};

module.exports = { createTokenVerifier, requireUser, requireAdmin, getRole };
