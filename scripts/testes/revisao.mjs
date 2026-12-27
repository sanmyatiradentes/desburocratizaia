// Rodar: node scripts/testes/revisao.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { consertar, aceita, revisar } = createRequire(import.meta.url)('../../api/_lib/revisao.js');
const c = (a, b) => assert.equal(consertar(a), b);
c('Reduzir o lead time em vinte por cento.', 'Reduzir o tempo total em 20%.');
c('Cair trinta e cinco por cento até junho', 'Cair 35% até junho');
c('Reduzir 15 por cento da fila', 'Reduzir 15% da fila');
c('O pedido de de certidão , hoje', 'O pedido de certidão, hoje');
c('Passa pela chefia e volta.', 'Passa pela chefia e volta.');
c('Vai a pé e a chefia assina', 'Vai a pé e a chefia assina');
assert.ok(aceita('Ouir o setor de protocolo antes de mudar', 'Ouvir o setor de protocolo antes de mudar'));
assert.ok(!aceita('Reduzir para 5 dias o prazo total', 'Reduzir para 3 dias o prazo total'));           // mudou número
assert.ok(!aceita('A chefia não precisa assinar o pedido', 'A chefia precisa assinar o pedido'));          // mudou sentido
assert.ok(!aceita('Digitalizar a pasta do arquivo central', 'Comprar um sistema novo de gestão eletrônica')); // reescreveu

const novo = () => ({ titulo: 'T', resumo: 'O lead time é de 25 dias.', primeiro_passo: 'Ouir o protocolo sobre a fila', cuidados: ['Avizar a equipe antes'],
  recomendacoes: [{ acao: 'Usar 1 formulário só', como: 'x', lei: 'Lei 14.129/2021, art. 3º' }], base_legal: [], dimensoes: [], fluxo: [], causas: [], desperdicios: [], indicadores: [] });
const ok = await revisar(novo(), '', async p => {
  const n = t => Number(new RegExp(`\\[(\\d+)\\] ${t}`).exec(p)[1]);
  return { correcoes: [{ n: n('Ouir'), texto: 'Ouvir o protocolo sobre a fila' }, { n: n('Avizar'), texto: 'Avisar a equipe antes' }, { n: n('Usar'), texto: 'Usar 2 formulários' }, { n: 999, texto: 'x' }], contradicoes: ['O prazo citado difere do informado.'] };
});
assert.equal(ok.primeiro_passo, 'Ouvir o protocolo sobre a fila'); assert.equal(ok.cuidados[0], 'Avisar a equipe antes');
assert.equal(ok.recomendacoes[0].acao, 'Usar 1 formulário só'); assert.equal(ok.recomendacoes[0].lei, 'Lei 14.129/2021, art. 3º');
assert.equal(ok.resumo, 'O tempo total é de 25 dias.'); assert.ok(ok.revisado && ok.contradicoes.length === 1);
const fora = await revisar(novo(), '', async () => { throw new Error('fora do ar'); });
assert.ok(fora.revisado === false && fora.resumo === 'O tempo total é de 25 dias.');
console.log('revisao: ok');
