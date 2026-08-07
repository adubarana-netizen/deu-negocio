/**
 * Constantes de negócio — backend
 */
const TAXA_MENSAL = 10.0;
const COTA_ANUNCIOS_MES = 10;

const SWIPE = {
  DIREITA: { acao: 'me_interessei', label: 'Me Interessei' },
  ESQUERDA: { acao: 'nao_me_interessei', label: 'Não Me Interessei' },
};

module.exports = { TAXA_MENSAL, COTA_ANUNCIOS_MES, SWIPE };
