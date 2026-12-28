// Rodar: node scripts/testes/conferir.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { conferir, oQueContou, naoContado, MARCA } = createRequire(import.meta.url)('../../api/_lib/conferir.js');
const P = { nome: 'Emissão de crachá', etapas: 'O servidor pede no RH, o RH imprime e a chefia assina.', tempo: 'uns 25 dias' };
const tipos = (frase, p = P, r = []) => naoContado(frase, oQueContou(p, r)).map(a => a.tipo);

// invenções
assert.deepEqual(tipos('O pedido leva 5 dias na chefia.'), ['tempo']);
assert.deepEqual(tipos('Fica de três a quatro dias na mesa.'), ['tempo', 'tempo']);
assert.deepEqual(tipos('Há fila no RH.'), ['fila']);
assert.deepEqual(tipos('O RH registra no SEI.'), ['sistema']);
assert.deepEqual(tipos('O RH digita no sistema.'), ['sistema']);
assert.deepEqual(tipos('O RH controla numa planilha.'), ['sistema']);
assert.deepEqual(tipos('Cerca de 40% volta.'), ['numero']);
// o que a pessoa contou não é marcado
assert.deepEqual(tipos('O processo leva 25 dias.'), []);
assert.deepEqual(tipos('O processo leva vinte e cinco dias.', { etapas: 'leva 25 dias' }), []);
assert.deepEqual(tipos('Leva 1 mês.', { etapas: 'demora 30 dias' }), []);
assert.deepEqual(tipos('Há fila na chefia.', { etapas: 'a chefia demora a assinar' }), []);
assert.deepEqual(tipos('O RH usa o SEI.', { etapas: 'mandamos pelo sei' }), []);
assert.deepEqual(tipos('O RH usa o SEI.', { etapas: 'não sei quem assina' }), ['sistema']);
assert.deepEqual(tipos('São 40 pedidos por mês.', { volume: '40 por mês' }), []);
assert.deepEqual(tipos('Os 8 desperdícios Lean aparecem.'), []);
assert.deepEqual(tipos('A Lei 13.460/2017 dá 30 dias para responder.'), []);
assert.deepEqual(tipos('Você não contou se há espera; a confirmar.'), []);
assert.deepEqual(tipos('É o que se espera do órgão.'), []);
// respostas: "não sei" não conta; "sim" confirma a pergunta; "não" nega
const r = (pergunta, resposta) => [{ pergunta, resposta }];
assert.deepEqual(tipos('Há fila no RH.', P, r('Onde acumula fila?', '')), ['fila']);
assert.deepEqual(tipos('Há fila no RH.', P, r('Acumula fila?', 'Não')), ['fila']);
assert.deepEqual(tipos('Há fila no RH.', P, r('Onde acumula fila?', 'No RH')), []);
assert.deepEqual(tipos('Para 5 dias.', P, r('Leva 5 dias?', 'Sim')), []);
assert.deepEqual(tipos('Para 5 dias.', P, r('Leva 5 dias?', 'Menos')), ['tempo']);

const rel = conferir({
  resumo: 'O crachá leva 25 dias. O pedido fica parado 10 dias no RH.', primeiro_passo: 'Abrir processo no SEI.',
  dimensoes: [{ nome: 'Tempo e filas', nota: 2, comentario: 'Não há retrabalho.' }],
  fluxo: [{ etapa: 'Aguardar na fila', classe: 'desperdício', comentario: 'Ninguém atende.' }, { etapa: 'Chefia assina', classe: 'necessária', comentario: 'Confere o pedido.' }],
  desperdicios: [{ tipo: 'espera', onde: 'No RH', efeito: 'Atrasa a entrega.' }], causas: [],
  recomendacoes: [{ acao: 'Criar uma planilha de controle', como: 'Concluir em 5 dias.' }],
  indicadores: [{ nome: 'Tempo', como_medir: 'x', meta: '10 dias' }], cuidados: [], contradicoes: ['O prazo difere.'],
  suposicoes: ['A chefia assina à mão.'], perguntas_em_aberto: ['Quem confere o pedido?'],
}, P, []);
assert.equal(rel.resumo, `O crachá leva 25 dias. O pedido fica parado 10 dias no RH (${MARCA}).`);
assert.equal(rel.fluxo[0].comentario, `Ninguém atende (${MARCA}).`);
assert.equal(rel.fluxo[1].comentario, 'Confere o pedido.');
assert.equal(rel.desperdicios[0].onde, `No RH (${MARCA})`);
assert.equal(rel.recomendacoes[0].como, 'Concluir em 5 dias (sugestão da IA, valide).');          // proposta não é invenção
assert.equal(rel.primeiro_passo, `Abrir processo no SEI (${MARCA}).`);
assert.equal(rel.indicadores[0].meta, '10 dias');                         // a meta tem selo próprio
for (const t of [/^O prazo difere/, /tempo de hoje citado \(10 dias\)/, /fila ou espera/, /\(SEI\)/, /^Suposição da IA: A chefia/, /^Falta saber: Quem confere/, /^As metas são/])
  assert.ok(rel.conferir.some(x => t.test(x)), String(t));
const limpo = conferir({ resumo: 'Tudo certo.', indicadores: [{ meta: 'x' }] }, { etapas: 'pede e recebe' }, []);
assert.deepEqual(limpo.conferir, ['Falta saber: Quanto tempo o processo leva hoje, do pedido à entrega?', 'As metas são sugestão da IA. O gestor precisa validar antes de adotar.']);
// o trecho citado no aviso sai como foi escrito, com acento
const trechos = (f, q = {}) => naoContado(f, oQueContou(q, [])).map(a => a.trecho);
assert.deepEqual(trechos('Fica três dias parado.'), ['três dias', 'parado']);
assert.deepEqual(trechos('Leva vinte e cinco dias e recebe 40 solicitações por mês.'), ['vinte e cinco dias', '40 solicitações']);
assert.deepEqual(trechos('Demora 1 mês; são 12 certidões.'), ['1 mês', '12 certidões']);
assert.deepEqual(trechos('É o que se espera: há fila na recepção.'), ['fila']);
assert.deepEqual(trechos('Fica tre\u0302s dias na mesa.'), ['três dias']);         // acento separado da letra
const av = conferir({ resumo: 'O RH demora três dias e junta 40 solicitações.' }, { etapas: 'pede e recebe' }, []).conferir.join(' ');
assert.ok(av.includes('(três dias)') && av.includes('(40 solicitações)') && !/tres dias|solicitacoes/.test(av));
console.log('conferir: ok');
