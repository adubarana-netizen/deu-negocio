const jwt = require('jsonwebtoken');
const config = require('../config');

function signUserToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      tipo: user.tipo,
    },
    config.jwtSecret,
    { expiresIn: '30d' }
  );
}

function requireUser(req, res, next) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ erro: 'Token ausente' });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = {
      id: Number(payload.sub),
      email: payload.email,
      tipo: payload.tipo,
    };
    next();
  } catch {
    return res.status(401).json({ erro: 'Token inválido ou expirado' });
  }
}

module.exports = { signUserToken, requireUser };
