/**
 * Pacotes de impulsionar — por QUANTIDADE de anúncios
 * Teto mensal: R$ 50,00 | Vigência do pacote: 30 dias
 * productId = ID do IAP na Play Console / RevenueCat
 */
window.IMPULSO_TETO_MES = 50;
window.IMPULSO_DIAS_PACOTE = 30;
window.IMPULSO_PACOTES = [
  { id: 'q1', productId: 'impulso_q1', limite: 1, valor: 8, label: '1 anúncio', desc: 'Impulsiona só 1 anúncio por 30 dias' },
  { id: 'q5', productId: 'impulso_q5', limite: 5, valor: 18, label: 'Até 5 anúncios', desc: 'Escolha até 5 para destacar' },
  { id: 'q10', productId: 'impulso_q10', limite: 10, valor: 28, label: 'Até 10 anúncios', desc: 'Cobre a cota mensal padrão' },
  { id: 'q20', productId: 'impulso_q20', limite: 20, valor: 38, label: 'Até 20 anúncios', desc: 'Para quem anuncia mais' },
  { id: 'q50', productId: 'impulso_q50', limite: 50, valor: 45, label: 'Até 50 anúncios', desc: 'Alto volume' },
  { id: 'todos', productId: 'impulso_todos', limite: null, valor: 50, label: 'Todos os anúncios', desc: 'Teto mensal — impulsiona tudo' },
];
window.INTERESSE_DIAS = 7;
