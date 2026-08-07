/**
 * Constantes compartilhadas — Deu Negócio
 */
module.exports = {
  APP_NAME: 'Deu Negócio',
  TAXA_MENSAL: 10.0,
  COTA_ANUNCIOS_MES: 10,
  IA_IMAGEM_FREE_LIMIT: 3,
  IA_IMAGEM_PACK_PRICE: 1.0,
  IA_IMAGEM_PACK_EXTRA: 5,

  SWIPE: {
    DIREITA: { acao: 'me_interessei', label: 'Me Interessei' },
    ESQUERDA: { acao: 'nao_me_interessei', label: 'Não Me Interessei' },
  },

  CATEGORIAS: [
    { id: 'lojista', label: 'Lojista' },
    { id: 'restaurante', label: 'Restaurante' },
    { id: 'servico', label: 'Prestador de serviço' },
    { id: 'autonomo', label: 'Autônomo' },
    { id: 'usado', label: 'Item usado' },
    { id: 'outro', label: 'Outro' },
  ],

  REGIOES: [
    {
      id: 'norte',
      label: 'Norte',
      estados: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'],
    },
    {
      id: 'nordeste',
      label: 'Nordeste',
      estados: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
    },
    {
      id: 'centro-oeste',
      label: 'Centro-Oeste',
      estados: ['DF', 'GO', 'MT', 'MS'],
    },
    {
      id: 'sudeste',
      label: 'Sudeste',
      estados: ['ES', 'MG', 'RJ', 'SP'],
    },
    {
      id: 'sul',
      label: 'Sul',
      estados: ['PR', 'RS', 'SC'],
    },
  ],

  STATUS_PAGAMENTO: ['pendente', 'pago', 'expirado', 'cancelado'],
  STATUS_ANUNCIO: ['pendente', 'aprovado', 'rejeitado', 'pausado', 'expirado'],
};
