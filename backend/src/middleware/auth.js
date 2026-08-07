/**

 * Middleware — autenticação admin via ADMIN_TOKEN do .env

 */

const config = require('../config');



function requireAdmin(req, res, next) {

  const expected = String(config.adminToken || '').trim();

  if (!expected) {

    return res.status(503).json({

      erro: 'ADMIN_TOKEN não configurado no .env',

    });

  }



  const token = String(req.headers['x-admin-token'] || '').trim();

  if (!token || token !== expected) {

    return res.status(401).json({ erro: 'Token de administrador inválido ou ausente' });

  }

  next();

}



module.exports = { requireAdmin };


