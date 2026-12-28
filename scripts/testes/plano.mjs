// Plano, metas, primeiro passo e ganho sem número que a pessoa não informou: servidor, tela, PDF, chat e diagnóstico guardado. Rodar: node scripts/testes/plano.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../../js/sustento.js'), { conferir } = require('../../api/_lib/conferir.js'), { ajustarRelatorio } = require('../../api/diagnostico.js');
const semTempo = { nome: 'Crachá', etapas: 'O servidor pede no RH e a chefia assina.' };
const comTempo = { ...semTempo, tempo: 'Uns 25 dias', volume: '40 pedidos por mês', incomodo: '30% dos pedidos voltam' };
const plano = (t, p = semTempo) => S.exibir({ recomendacoes: [{ acao: 'A', como: t }], causas: [] }, p, []).recomendacoes[0].como;
const PZ = '[prazo a definir pelo gestor]', PC = '[percentual a definir pelo gestor]';

// número que ninguém informou sai, e a frase continua inteira
for (const [de, para] of [
  ['Fixar prazo de 5 dias úteis para a chefia assinar.', `Fixar prazo de ${PZ} para a chefia assinar.`],
  ['Assinar em até 48 horas.', `Assinar em até ${PZ}.`], ['Fazer um piloto por uma semana.', `Fazer um piloto por ${PZ}.`],
  ['Concluir em vinte e cinco dias.', `Concluir em ${PZ}.`], ['Testar por 10 a 15 dias. Depois avaliar.', `Testar por ${PZ}. Depois avaliar.`],
  ['Reduzir em 50% os pedidos devolvidos.', `Reduzir em ${PC} os pedidos devolvidos.`], ['Cortar pela metade a espera.', `Cortar em ${PC} a espera.`],
  ['Reduzir trinta por cento do retrabalho.', `Reduzir ${PC} do retrabalho.`], ['Economizar R$ 5.000 por mês.', 'Economizar [valor a definir pelo gestor] por mês.'],
  ['Em 30 (trinta) dias, revisar.', `Em ${PZ}, revisar.`], ['Ficar 2 vezes mais rápido.', 'Ficar [ganho a definir pelo gestor] mais rápido.'],
  ['Acompanhar por 1 a 2 meses, com reunião de 15 minutos.', `Acompanhar por ${PZ}, com reunião de 15 minutos.`],
  ['Reunir 2 servidores do setor.', 'Reunir 2 servidores do setor (sugestão da IA, valide).']]) assert.equal(plano(de), para);

// o que não pode disparar: prazo legal, tarefa curta, horário, conteúdo do site e frase comum
for (const t of ['Responder em até 20 dias, prazo da Lei 12.527/2011.', 'Observar o prazo legal de 30 dias.', 'Cumprir o art. 49 da Lei 9.784/1999.', 'Reserve 30 minutos para conversar com a equipe.',
  'Reunião de 1 hora com a chefia.', 'Fazer a trilha de 21 dias do site.', 'Usar os 5 porquês com a equipe.', 'Escolher um dia para conversar com a chefia.', 'Pedir um documento só uma vez.', 'Atender das 8 às 14 horas.',
  'Deixar o pedido 100% digital.', 'Juntar as duas conferências em uma.', 'Definir quem assina na ausência da chefia.', 'Medir o tempo de cada etapa.', 'Separar os pedidos simples dos complexos.', 'Avisar quem pediu a cada mudança.',
  'Colocar um segundo servidor para conferir.', 'Fazer o passo 1 antes do passo 2.', 'Publicar a lista de documentos no site.', 'Avaliar o resultado no fim do mês.']) assert.equal(plano(t), t);

// o que a pessoa informou fica; com um tempo de hoje para comparar, o prazo proposto fica com o selo
assert.equal(plano('Mostrar que hoje leva 25 dias.', comTempo), 'Mostrar que hoje leva 25 dias.');
assert.equal(plano('Atacar os 30% que voltam e os 40 pedidos por mês.', comTempo), 'Atacar os 30% que voltam e os 40 pedidos por mês.');
assert.equal(plano('Reduzir de 25 para 10 dias.', comTempo), 'Reduzir de 25 para 10 dias (sugestão da IA, valide).');
assert.equal(plano('Reduzir em 60% as devoluções.', comTempo), `Reduzir em ${PC} as devoluções.`);

const meta = (m, p = semTempo) => S.exibir({ indicadores: [{ nome: 'Prazo de resposta', como_medir: 'Datas do protocolo', meta: m }], causas: [] }, p, []).indicadores[0];
for (const m of ['Responder em até cinco dias', 'Cortar pela metade', 'Até 10 dias', '90%', 'Noventa por cento']) assert.equal(meta(m).meta, S.META_A_DEFINIR, m);
assert.equal(meta('Até 20 dias, prazo da Lei 12.527/2011').a_definir, undefined);
assert.equal(meta('Publicar a lista').a_definir, undefined); assert.equal(meta('Até 10 dias', comTempo).meta, 'Até 10 dias');

const ia = () => ({ titulo: 'Diagnóstico', resumo: 'O pedido passa pela chefia. O ganho esperado é reduzir o tempo em 45%. Hoje leva 40 dias.', nota_geral: 3, dimensoes: [], fluxo: [{ etapa: 'Assinatura', classe: 'necessária', comentario: 'Leva 7 dias.' }], desperdicios: [], causas: [],
  recomendacoes: [{ acao: 'Fixar prazo de 5 dias', como: 'Testar por 60 dias.', horizonte: 'rápida', impacto: 'alto', esforco: 'baixo' }], base_legal: [], cuidados: ['Revisar em 90 dias.'],
  indicadores: [{ nome: 'Tempo total', como_medir: 'Medir por 15 dias', meta: 'Em até cinco dias' }], primeiro_passo: 'Chamar a chefia em até 3 dias.' });
const INVENTADO = /45%|5 dias|60 dias|90 dias|15 dias|cinco dias|3 dias|até 30 dias|até 6 meses/;
const novo = conferir(ajustarRelatorio(ia()), semTempo, []);
assert.doesNotMatch(JSON.stringify(novo), INVENTADO); assert.match(novo.resumo, /40 dias \(suposição da IA, confirme\)/);
assert.ok(!novo.conferir.some(x => /45%|^As metas são/.test(x)), 'aviso de número que já saiu'); assert.ok(novo.conferir.some(x => /40 dias/.test(x)));
const uma = JSON.stringify(novo); assert.equal(JSON.stringify(S.exibir(novo, semTempo, [])), uma); // passar de novo não muda

// diagnóstico antigo: tela, PDF e chat saem certos, e o guardado não muda (nem quando a pessoa já mexeu no formulário)
const velho = { fase: 'relatorio', processo: semTempo, respostas: [], relatorio: ia(), data: 1 }, disco = {}, escrito = [];
const raiz = { innerHTML: '', ouvir: {}, addEventListener(t, f) { this.ouvir[t] = f; }, scrollIntoView() {} };
const doc = new Proxy({}, { get: (_, k) => k === 'text' ? t => escrito.push([].concat(t).join(' ')) : k === 'splitTextToSize' ? t => [t] : k === 'getTextWidth' ? () => 10 : k === 'getNumberOfPages' ? () => 1 : k === 'output' ? () => 'x' : () => {} });
const ctx = { document: { getElementById: i => i === 'dg-app' ? raiz : null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
  localStorage: { getItem: k => k === 'dbia_diag' ? JSON.stringify(velho) : null, setItem: (k, v) => { disco[k] = v; } }, history: { state: null, replaceState() {}, pushState() {} },
  location: {}, navigator: { userAgent: '' }, File: class {}, alert: m => { throw new Error(m); }, addEventListener() {}, matchMedia: () => ({ matches: false }), console,
  fetch: () => { throw new Error('não pode chamar a IA'); }, jspdf: { jsPDF: function () { return doc; } }, preencher: t => { ctx.levado = t; } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['sustento', 'diagnostico']) vm.runInContext(fs.readFileSync(new URL(`../../js/${f}.js`, import.meta.url), 'utf8'), ctx);
const clicar = id => raiz.ouvir.click({ target: { closest: () => ({ id, dataset: {}, textContent: '' }) } });
await clicar('dg-pdf'); await new Promise(k => setTimeout(k, 10));
clicar('dg-conversar');
for (const [onde, t] of Object.entries({ tela: raiz.innerHTML, pdf: escrito.join('\n'), chat: ctx.dbiaDiagnostico() + ctx.levado })) {
  assert.doesNotMatch(t, INVENTADO, onde); assert.match(t, /a definir pelo gestor/, onde); assert.doesNotMatch(t, /undefined|NaN/, onde);
}
for (const t of [raiz.innerHTML, escrito.join('\n')]) { assert.match(t, /Impacto e esforço são estimativa da IA/); assert.match(t, /Leva 7 dias \(suposição da IA, confirme\)/); }
clicar('dg-refazer'); assert.deepEqual(JSON.parse(disco.dbia_diag).relatorio, ia());
// celular antigo: o arquivo da página não pode usar "(?<!" nem "(?<="
assert.doesNotMatch(fs.readFileSync(new URL('../../js/sustento.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''), /\(\?<[!=]/);
console.log('plano: ok');
