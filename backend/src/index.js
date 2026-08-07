/**
 * Deu Negócio — API segura (SQLite local + JWT)
 * Sem custo de cloud DB. Secrets só no .env.
 */
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { getDb } = require('./db/sqlite');
const adminRouter = require('./routes/admin');
const { router: adminOpsRouter, getPublicConfig } = require('./services/adminOps');
const anunciosRouter = require('./routes/anuncios');
const pagamentosRouter = require('./routes/pagamentos');
const interessesRouter = require('./routes/interesses');
const authRouter = require('./routes/auth');
const iaRouter = require('./routes/ia');
const billingRouter = require('./routes/billing');
const ticketsRouter = require('./routes/tickets');
const webhooksRouter = require('./routes/webhooks');
const denunciasRouter = require('./routes/denuncias');

getDb();

const app = express();
const PORT = config.port;

const corsOpts = config.corsOrigins.includes('*')
  ? { origin: true }
  : {
      origin(origin, cb) {
        if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
        return cb(new Error('CORS bloqueado'));
      },
    };

app.use(cors(corsOpts));
app.use(express.json({ limit: '12mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'Deu Negócio',
    security: {
      auth: 'jwt+bcrypt',
      db: 'sqlite-local',
      ia: 'server-quota+worker-secret',
    },
  });
});

app.use('/api/auth', authRouter);
app.use('/api/ia', iaRouter);
app.use('/api/billing', billingRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/denuncias', denunciasRouter);
app.use('/api/admin', adminRouter);
app.use('/api/admin', adminOpsRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/anuncios', anunciosRouter);
app.use('/api/pagamentos', pagamentosRouter);
app.use('/api/interesses', interessesRouter);

/** Config pública (sem secrets) — app lê no boot */
app.get('/api/config', (_req, res) => {
  try {
    res.json({ ok: true, config: getPublicConfig() });
  } catch (err) {
    res.status(500).json({ erro: String(err?.message || err) });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Deu Negócio API segura em 0.0.0.0:${PORT}`);
});
