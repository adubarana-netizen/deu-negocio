const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { getDb } = require('../db/sqlite');
const { signUserToken, requireUser } = require('../middleware/authUser');
const { encryptSensitive, hashDoc } = require('../crypto/sensitive');
const { smtpReady, sendVerificationCode } = require('../mail');
const config = require('../config');
const { rateLimit, clientIp } = require('../middleware/rateLimit');
const { trialPublicFields, ensureTrialColumns } = require('../services/trialGratis');

const router = express.Router();
const SALT_ROUNDS = 12;

function publicUser(row) {
  ensureTrialColumns(getDb());
  return {
    id: row.id,
    email: row.email,
    nome: row.nome,
    telefone: row.telefone,
    tipo: row.tipo,
    status: row.status,
    email_verificado: !!row.email_verificado,
    perfil_definido: !!row.perfil_definido,
    imagens_geradas_ia_count: row.imagens_geradas_ia_count,
    imagens_ia_limite: row.imagens_ia_limite,
    cota_extra_slots: row.cota_extra_slots,
    taxa_paga_mes: row.taxa_paga_mes || null,
    ...trialPublicFields(row),
  };
}

function makeCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function guardAuthRate(req, res, bucket) {
  const ip = clientIp(req);
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  const byIp = rateLimit(`auth:${bucket}:ip:${ip}`, 30, 15 * 60 * 1000);
  const byEmail = email
    ? rateLimit(`auth:${bucket}:email:${email}`, 10, 15 * 60 * 1000)
    : { ok: true };
  if (!byIp.ok || !byEmail.ok) {
    res.status(429).json({
      erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    });
    return false;
  }
  return true;
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

async function issueEmailCode(db, userId, email) {
  const code = makeCode();
  const exp = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  db.prepare(
    `UPDATE users SET email_codigo_hash = ?, email_codigo_expira = ?, atualizado_em = datetime('now') WHERE id = ?`
  ).run(hashCode(code), exp, userId);

  const sent = await sendVerificationCode(email, code);
  return { code, sent };
}

router.post('/register', async (req, res) => {
  try {
    if (!guardAuthRate(req, res, 'register')) return;
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const nome = String(req.body?.nome || '').trim();
    const senha = String(req.body?.senha || '');
    const telefone = String(req.body?.telefone || '').trim();
    const tipo = String(req.body?.tipo || 'cliente');
    const docTipo = String(req.body?.docTipo || '').toLowerCase();
    const docNumero = String(req.body?.docNumero || '').replace(/\D/g, '');

    if (!email || !nome || senha.length < 6) {
      return res.status(400).json({ erro: 'Nome, e-mail e senha (mín. 6) são obrigatórios' });
    }
    if (!['cliente', 'anunciante', 'ambos'].includes(tipo)) {
      return res.status(400).json({ erro: 'Tipo de conta inválido' });
    }

    const db = getDb();
    const deleted = db
      .prepare('SELECT 1 FROM historico_usuarios_deletados WHERE email = ? COLLATE NOCASE LIMIT 1')
      .get(email);
    if (deleted) {
      return res.status(403).json({
        erro:
          'Este e-mail, CPF ou CNPJ já está vinculado a uma conta ou já usou o período gratuito.',
      });
    }

    if (docNumero) {
      const h = hashDoc(docNumero);
      const used = db.prepare('SELECT 1 FROM docs_privados WHERE numero_hash = ? LIMIT 1').get(h);
      const hist = db
        .prepare('SELECT 1 FROM historico_usuarios_deletados WHERE doc_hash = ? LIMIT 1')
        .get(h);
      if (used || hist) {
        return res.status(403).json({ erro: 'CPF/CNPJ já utilizado (antifraude)' });
      }
    }

    const senha_hash = await bcrypt.hash(senha, SALT_ROUNDS);
    const requireEmail = smtpReady();
    // tipo inicial só placeholder; perfil_definido=0 força tela Cliente/Anunciante no app
    const tipoInicial = ['cliente', 'anunciante', 'ambos'].includes(tipo) ? tipo : 'cliente';
    const info = db
      .prepare(
        `INSERT INTO users (email, nome, telefone, tipo, senha_hash, email_verificado, status, perfil_definido)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        email,
        nome,
        telefone || null,
        tipoInicial,
        senha_hash,
        requireEmail ? 0 : 1,
        requireEmail ? 'pendente' : 'ativo'
      );

    if (docNumero && (docTipo === 'cpf' || docTipo === 'cnpj')) {
      db.prepare(
        `INSERT INTO docs_privados (usuario_id, tipo, numero_cipher, numero_hash)
         VALUES (?, ?, ?, ?)`
      ).run(info.lastInsertRowid, docTipo, encryptSensitive(docNumero), hashDoc(docNumero));
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);

    if (requireEmail) {
      const { code, sent } = await issueEmailCode(db, user.id, email);
      const payload = {
        precisaConfirmarEmail: true,
        email,
        usuario: publicUser(user),
        mensagem: sent.ok
          ? 'Enviamos um código de 6 dígitos para o seu e-mail.'
          : 'Não foi possível enviar o e-mail. Tente reenviar o código.',
      };
      if (!sent.ok && config.emailDevCode) {
        payload.codigoTemporario = code;
        payload.mensagem =
          'Modo teste: SMTP não enviou. Use o código exibido (configure SMTP_HOST/USER/PASS no .env para e-mail real).';
      }
      return res.status(201).json(payload);
    }

    const token = signUserToken(user);
    return res.status(201).json({
      token,
      usuario: publicUser(user),
      precisaConfirmarEmail: false,
      mensagem:
        'Conta criada. Para exigir confirmação por e-mail, configure SMTP no .env do servidor.',
    });
  } catch (err) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ erro: 'E-mail já cadastrado' });
    }
    return res.status(500).json({ erro: 'Falha no cadastro', detail: String(err?.message || err) });
  }
});

router.post('/verify-email', async (req, res) => {
  if (!guardAuthRate(req, res, 'verify')) return;
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  const code = String(req.body?.codigo || req.body?.code || '').trim();
  if (!email || code.length < 4) {
    return res.status(400).json({ erro: 'Informe e-mail e o código recebido' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  if (!user) return res.status(404).json({ erro: 'Conta não encontrada' });
  if (user.email_verificado) {
    const token = signUserToken(user);
    return res.json({ token, usuario: publicUser(user), jaVerificado: true });
  }
  if (!user.email_codigo_hash || !user.email_codigo_expira) {
    return res.status(400).json({ erro: 'Nenhum código pendente. Peça o reenvio.' });
  }
  if (new Date(user.email_codigo_expira).getTime() < Date.now()) {
    return res.status(400).json({ erro: 'Código expirado. Peça o reenvio.' });
  }
  if (hashCode(code) !== user.email_codigo_hash) {
    return res.status(400).json({ erro: 'Código inválido' });
  }

  db.prepare(
    `UPDATE users SET email_verificado = 1, status = 'ativo', email_codigo_hash = NULL,
      email_codigo_expira = NULL, atualizado_em = datetime('now') WHERE id = ?`
  ).run(user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return res.json({ token: signUserToken(updated), usuario: publicUser(updated) });
});

router.post('/resend-verification', async (req, res) => {
  if (!guardAuthRate(req, res, 'resend')) return;
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  if (!email) return res.status(400).json({ erro: 'Informe o e-mail' });

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  if (!user) return res.status(404).json({ erro: 'Conta não encontrada' });
  if (user.email_verificado) {
    return res.json({ ok: true, mensagem: 'E-mail já confirmado' });
  }

  const { code, sent } = await issueEmailCode(db, user.id, email);
  const payload = {
    ok: true,
    mensagem: sent.ok
      ? 'Código reenviado para o e-mail.'
      : 'Falha ao enviar. Verifique o SMTP ou use o código de teste.',
  };
  if (!sent.ok && config.emailDevCode) payload.codigoTemporario = code;
  return res.json(payload);
});

router.post('/login', async (req, res) => {
  if (!guardAuthRate(req, res, 'login')) return;
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  const senha = String(req.body?.senha || '');
  if (!email || !senha) {
    return res.status(400).json({ erro: 'E-mail ou senha obrigatórios' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  if (!user) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
  }
  if (user.status === 'suspenso') {
    return res.status(403).json({ erro: 'Conta suspensa pela moderação.' });
  }
  if (user.status === 'bloqueado') {
    const ate = user.bloqueado_ate ? new Date(user.bloqueado_ate) : null;
    if (ate && !Number.isNaN(ate.getTime()) && ate.getTime() <= Date.now()) {
      db.prepare(
        `UPDATE users SET status = 'ativo', bloqueado_ate = NULL, bloqueio_motivo = NULL,
           atualizado_em = datetime('now') WHERE id = ?`
      ).run(user.id);
      user.status = 'ativo';
      user.bloqueado_ate = null;
    } else {
      const msg = ate
        ? `Conta bloqueada até ${ate.toLocaleString('pt-BR')}.`
        : 'Conta bloqueada permanentemente pela moderação.';
      return res.status(403).json({
        erro: user.bloqueio_motivo ? `${msg} Motivo: ${user.bloqueio_motivo}` : msg,
        bloqueado: true,
        bloqueado_ate: user.bloqueado_ate || null,
      });
    }
  }

  const ok = await bcrypt.compare(senha, user.senha_hash);
  if (!ok) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos' });
  }

  if (!user.email_verificado && user.status === 'pendente') {
    return res.status(403).json({
      erro: 'Confirme seu e-mail antes de entrar. Use o código enviado.',
      precisaConfirmarEmail: true,
      email: user.email,
    });
  }

  return res.json({ token: signUserToken(user), usuario: publicUser(user) });
});

router.patch('/perfil', requireUser, (req, res) => {
  const tipo = String(req.body?.tipo || '').trim();
  if (!['cliente', 'anunciante', 'ambos'].includes(tipo)) {
    return res.status(400).json({ erro: 'Tipo de perfil inválido' });
  }
  const db = getDb();
  const { ensureGratisAteFromCadastro } = require('../services/trialGratis');
  db.prepare(
    `UPDATE users SET tipo = ?, perfil_definido = 1, atualizado_em = datetime('now') WHERE id = ?`
  ).run(tipo, req.user.id);
  let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (tipo === 'anunciante' || tipo === 'ambos') {
    user = ensureGratisAteFromCadastro(db, user);
  }
  return res.json({ usuario: publicUser(user) });
});

router.get('/me', requireUser, (req, res) => {
  const db = getDb();
  const { ensureGratisAteFromCadastro } = require('../services/trialGratis');
  let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });
  if (user.tipo === 'anunciante' || user.tipo === 'ambos') {
    user = ensureGratisAteFromCadastro(db, user);
  }
  return res.json({ usuario: publicUser(user) });
});

/**
 * Exclusão de conta (LGPD / Play Store).
 * Mantém e-mail + hash do documento em historico_usuarios_deletados (antifraude).
 * Engatilhado: funciona já; finalize na Console com URL de exclusão se pedirem.
 */
router.delete('/me', requireUser, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });

  const motivo = String(req.body?.motivo || 'conta_excluida').slice(0, 120);
  const doc = db
    .prepare('SELECT numero_hash FROM docs_privados WHERE usuario_id = ?')
    .get(user.id);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO historico_usuarios_deletados (email, doc_hash, motivo) VALUES (?, ?, ?)`
    ).run(user.email, doc?.numero_hash || null, motivo);

    db.prepare(
      `DELETE FROM anuncios WHERE anunciante_id = ? OR anunciante_email = ? COLLATE NOCASE`
    ).run(user.id, user.email);
    db.prepare(`DELETE FROM docs_privados WHERE usuario_id = ?`).run(user.id);
    db.prepare(`DELETE FROM users WHERE id = ?`).run(user.id);
  });

  try {
    tx();
  } catch (err) {
    console.error('[auth/delete]', err);
    return res.status(500).json({ erro: 'Falha ao excluir conta' });
  }

  return res.json({ ok: true, mensagem: 'Conta excluída permanentemente' });
});

module.exports = router;
