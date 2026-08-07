const express = require('express');
const { SWIPE } = require('../models/business');

const router = express.Router();

/**
 * Registra swipe do cliente
 * direita → Me Interessei | esquerda → Não Me Interessei
 */
router.post('/', (req, res) => {
  const { clienteId, anuncioId, direcao } = req.body || {};

  if (!clienteId || !anuncioId || !['direita', 'esquerda'].includes(direcao)) {
    return res.status(400).json({
      erro: 'Informe clienteId, anuncioId e direcao (direita|esquerda)',
      labels: {
        direita: SWIPE.DIREITA.label,
        esquerda: SWIPE.ESQUERDA.label,
      },
    });
  }

  const swipe = direcao === 'direita' ? SWIPE.DIREITA : SWIPE.ESQUERDA;
  const liberarContato = swipe.acao === 'me_interessei';

  res.status(201).json({
    acao: swipe.acao,
    label: swipe.label,
    liberarContato,
    mensagem: liberarContato
      ? 'Me Interessei — contato do anunciante liberado.'
      : 'Não Me Interessei — anúncio descartado.',
  });
});

module.exports = router;
