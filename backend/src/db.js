/**
 * Acesso ao banco — credenciais exclusivas do .env (nunca no client).
 * Use config.database.* / DATABASE_URL.
 */
const config = require('../config');

function getDatabaseConfig() {
  const db = config.database;
  if (db.url) {
    return { connectionString: db.url };
  }
  return {
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.name,
  };
}

function assertDatabaseConfigured() {
  const db = config.database;
  const ok = Boolean(db.url || (db.user && db.password && db.name));
  if (!ok) {
    throw new Error(
      'Banco não configurado. Defina DATABASE_URL ou DATABASE_USER/PASSWORD/NAME no .env da raiz.'
    );
  }
  return getDatabaseConfig();
}

module.exports = {
  getDatabaseConfig,
  assertDatabaseConfigured,
};
