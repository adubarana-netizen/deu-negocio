/**
 * Limpa contas, anúncios e dados de teste do SQLite + moderation.json
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..');
const dbPath = path.join(root, 'data', 'deu-negocio.sqlite');
const modPath = path.join(root, 'data', 'moderation.json');

const db = new DatabaseSync(dbPath);
const tables = db
  .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`)
  .all();

console.log('Tabelas:', tables.map((t) => t.name).join(', '));

for (const t of tables) {
  try {
    const before = db.prepare(`SELECT COUNT(*) AS c FROM "${t.name}"`).get().c;
    db.exec(`DELETE FROM "${t.name}"`);
    console.log(`${t.name}: ${before} -> 0`);
  } catch (e) {
    console.log(`${t.name} ERRO: ${e.message}`);
  }
}

try {
  db.exec('VACUUM');
} catch (_) {}
db.close();

fs.writeFileSync(
  modPath,
  JSON.stringify({ denuncias: [], bloqueios: [], tickets_suporte: [] }, null, 2)
);
console.log('moderation.json limpo');
console.log('OK — servidor limpo (contas, anúncios, tickets, etc.)');
