// Nota só com dados e causa só do relato: servidor, tela, PDF e diagnóstico guardado. Rodar: node scripts/testes/sustento.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../../js/sustento.js'), { conferir } = require('../../api/_lib/conferir.js'), { ajustarRelatorio } = require('../../api/diagnostico.js');
const NOMES = S.DIMENSOES.map(d => d.nome);
const com = (p, r = []) => S.DIMENSOES.filter(d => S.temDados(d, p, r)).map(d => NOMES.indexOf(d.nome));
const r = (pergunta, resposta) => [{ pergunta, resposta }];

// o que sustenta cada parte
assert.deepEqual(com({ nome: 'Emissão de certidão digital', orgao: 'Protocolo', saida: 'documento assinado' }), []); // nome e entrega não sustentam
assert.deepEqual(com({ etapas: 'O servidor pede, o RH analisa e devolve.' }), [0]);
assert.deepEqual(com({ etapas: 'É ruim.' }), []);
assert.deepEqual(com({ etapas: 'x', tempo: 'não sei' }), []);
assert.deepEqual(com({ etapas: 'x', tempo: 'uns 25 dias' }), [2]);
assert.deepEqual(com({ etapas: 'x', volume: '30 por mês' }), []);          // volume não é tempo
assert.deepEqual(com({ etapas: 'x' }, r('Quanto tempo o documento fica parado?', '')), []);
assert.deepEqual(com({ etapas: 'x' }, r('Quanto tempo o documento fica parado?', 'Não sei')), []);
assert.deepEqual(com({ etapas: 'x' }, r('Quanto tempo o documento fica parado?', 'Pouco')), [2]);
assert.deepEqual(com({ etapas: 'x' }, r('Vocês usam algum sistema?', 'Não')), [3]);   // "não" também é informação
assert.deepEqual(com({ etapas: 'x' }, r('Quem assina?', 'O diretor')), [1]);
assert.deepEqual(com({ etapas: 'x', incomodo: 'O cidadão reclama' }), [4]);
assert.deepEqual(com({ etapas: 'x', entrada: 'O cidadão' }), []);
assert.deepEqual(com({ etapas: 'x', incomodo: 'não sei' }), []);

const ia = () => ({ titulo: 'T', resumo: 'O pedido passa pelo RH.', nota_geral: 2, dimensoes: NOMES.map(nome => ({ nome, nota: 4, comentario: 'Há fila e uso do SEI.' })),
  fluxo: [], desperdicios: [], recomendacoes: [], indicadores: [], cuidados: [], primeiro_passo: 'Conversar.', base_legal: [],
  causas: [{ problema: 'Pedidos voltam', causa_raiz: 'Falta documento no pedido', perguntar: 'Qual documento falta mais?' },
    { problema: 'Demora na chefia', causa_raiz: 'Cultura de centralização das decisões', perguntar: 'Por que a pasta fica 10 dias na fila?' }] });
const P = { nome: 'Crachá', etapas: 'O servidor pede no RH e a chefia assina. Muitos pedidos voltam porque falta documento.' };
const x = conferir(ajustarRelatorio(ia()), P, []);
assert.deepEqual(x.dimensoes.map(d => d.nota), [4, 4, null, null, null]);
assert.equal(x.nota_geral, null);                                         // só 2 de 5
assert.ok(x.dimensoes.slice(2).every(d => d.sem_dados && /^Falta saber: .*\?$/.test(d.comentario)));
assert.match(x.conferir[0], /^Sem dados para avaliar: Tempo e filas, Uso de tecnologia, Foco em quem é atendido\./);
assert.deepEqual(x.causas[0], { problema: 'Pedidos voltam', causa_raiz: 'Falta documento no pedido' });
assert.equal(x.causas[1].a_confirmar, true); assert.equal(x.causas[1].perguntar, S.PERGUNTA_CAUSA); // a pergunta inventava 10 dias
const dado = JSON.stringify(x); S.sustentar(x, P, []); assert.equal(JSON.stringify(x), dado);       // repetir não muda
// a nota é a média das partes com dados
const y = ia(); y.dimensoes.forEach((d, i) => { d.nota = [1, 1, 3, 5, 5][i]; });
conferir(ajustarRelatorio(y), { ...P, tempo: '25 dias' }, []);
assert.equal(y.nota_geral, 2); assert.equal(y.avaliadas, 3);
// parte que a IA esqueceu de avaliar não ganha nota 1
const z = ia(); z.dimensoes.length = 1; conferir(ajustarRelatorio(z), P, []); assert.equal(z.dimensoes.length, 5); assert.equal(z.dimensoes[1].nota, null);
// causa negada ou só perguntada não vale como contada
const causa = (c, p, rs = []) => !S.sustentar({ causas: [{ problema: c, causa_raiz: c }] }, p, rs).causas[0].a_confirmar;
assert.equal(causa('A chefia centraliza a assinatura', { etapas: 'A chefia não centraliza a assinatura' }), false);
assert.equal(causa('A chefia centraliza a assinatura', { etapas: 'x' }, r('A chefia centraliza a assinatura?', 'Não')), false);
assert.equal(causa('A chefia centraliza a assinatura', { etapas: 'x' }, r('A chefia centraliza a assinatura?', 'Não sei')), false);
assert.equal(causa('A chefia centraliza a assinatura', { etapas: 'x' }, r('A chefia centraliza a assinatura?', 'Sim')), true);

// diagnóstico antigo guardado: a página acerta ao abrir, sem chamar a IA; tela e PDF mostram igual
const velho = { fase: 'relatorio', processo: P, respostas: [], relatorio: Object.assign(ia(), { conferir: [], texto_v: 2, titulo: 'Velho' }), data: 1 };
delete velho.relatorio.causas[1].perguntar;
const raiz = { innerHTML: '', ouvir: {}, addEventListener(t, f) { this.ouvir[t] = f; }, scrollIntoView() {} }, escrito = [];
const doc = new Proxy({}, { get: (_, k) => k === 'text' ? t => escrito.push([].concat(t).join(' ')) : k === 'splitTextToSize' ? t => [t] : k === 'getTextWidth' ? () => 10 : k === 'getNumberOfPages' ? () => 1 : k === 'output' ? () => 'x' : () => {} });
const ctx = { document: { getElementById: i => i === 'dg-app' ? raiz : null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
  localStorage: { getItem: k => k === 'dbia_diag' ? JSON.stringify(velho) : null, setItem() {} }, history: { state: null, replaceState() {}, pushState() {} },
  location: {}, navigator: { userAgent: '' }, File: class {}, alert: m => { throw new Error(m); }, addEventListener() {}, matchMedia: () => ({ matches: false }), console,
  fetch: () => { throw new Error('não pode chamar a IA'); }, jspdf: { jsPDF: function () { return doc; } } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['sustento', 'diagnostico']) vm.runInContext(fs.readFileSync(new URL(`../../js/${f}.js`, import.meta.url), 'utf8'), ctx);
await raiz.ouvir.click({ target: { closest: () => ({ id: 'dg-pdf', dataset: {}, textContent: '' }) } });
await new Promise(k => setTimeout(k, 10));
for (const saida of [raiz.innerHTML, escrito.join('\n')]) {
  assert.equal(saida.match(/sem dados para avaliar/g).length, 3); assert.match(saida, /sem dados para dar nota/);
  assert.match(saida, /Possível causa, a confirmar: Cultura/); assert.match(saida, /O que perguntar: Quem faz/); assert.match(saida, /Causa: Falta documento/);
  assert.doesNotMatch(saida, /null|undefined|NaN/);
}
assert.equal(raiz.innerHTML.match(/dg-bol/g).length, 2);
console.log('sustento: ok');
