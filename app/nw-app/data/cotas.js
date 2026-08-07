/**
 * Pacotes para liberar MAIS anúncios (além da cota base de 10)
 * Vigência: mês corrente
 * productId = ID do IAP na Play Console / RevenueCat
 */
window.COTA_BASE = 10;
window.COTA_PACOTES = [
  { id: 'c5', productId: 'cota_c5', extra: 5, valor: 10, label: '+5 anúncios', desc: 'Total 15 no mês' },
  { id: 'c10', productId: 'cota_c10', extra: 10, valor: 18, label: '+10 anúncios', desc: 'Total 20 no mês' },
  { id: 'c20', productId: 'cota_c20', extra: 20, valor: 30, label: '+20 anúncios', desc: 'Total 30 no mês' },
  { id: 'c50', productId: 'cota_c50', extra: 50, valor: 45, label: '+50 anúncios', desc: 'Total 60 no mês' },
  { id: 'cilim', productId: 'cota_cilim', extra: null, valor: 50, label: 'Ilimitado no mês', desc: 'Sem teto de anúncios neste mês' },
];

/**
 * Rótulos de preço conforme tipo de negócio
 */
window.PRECO_POR_TIPO = {
  autonomo: {
    label: 'Valor do serviço (R$)',
    placeholder: 'Ex.: 80 — ou deixe vazio se for sob consulta',
    hint: 'Autônomos: informe o valor do serviço ou “a partir de”.',
  },
  restaurante: {
    label: 'Preço do prato / combo (R$)',
    placeholder: 'Ex.: 32,90',
    hint: 'Restaurantes: preço do prato, combo ou refeição.',
  },
  loja: {
    label: 'Preço do produto (R$)',
    placeholder: 'Ex.: 149,90',
    hint: 'Lojas: preço do produto anunciado.',
  },
  servico: {
    label: 'Valor do serviço (R$)',
    placeholder: 'Ex.: 120',
    hint: 'Prestadores: valor do serviço ou visita.',
  },
  usado: {
    label: 'Preço do item (R$)',
    placeholder: 'Ex.: 250',
    hint: 'Itens usados: quanto você pede pelo item.',
  },
  outro: {
    label: 'Preço / referência (R$)',
    placeholder: 'Ex.: 50',
    hint: 'Opcional — valor de referência para o cliente.',
  },
};
