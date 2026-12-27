// Voltar (botão da página e do navegador) mostra o diagnóstico já feito, sem chamar a IA de novo.
// Roda js/diagnostico.js com uma página de mentira. Rodar: node scripts/testes/voltar.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const codigo = fs.readFileSync(new URL('../../js/diagnostico.js', import.meta.url), 'utf8');
const espera = () => new Promise(r => setTimeout(r, 5));

function abrir(guardado) {
  const disco = new Map(guardado || [['dbia_consent', '1']]), ouvir = {}, campos = {}, pedidos = [];
  const raiz = { innerHTML: '', addEventListener: (t, f) => { ouvir[t] = f; }, scrollIntoView() {} };
  const pilha = [{ state: null }]; let pos = 0;
  const history = { get state() { return pilha[pos].state; }, replaceState(s) { pilha[pos].state = s; }, pushState(s) { pilha.splice(++pos); pilha.push({ state: s }); } };
  let popstate, responder = c => c.acao === 'relatorio'
    ? { relatorio: { titulo: 'D' + pedidos.length, resumo: 'r', nota_geral: 2, recomendacoes: [], conferir: ['Falta saber: quem assina?'] } }
    : c.respostas.length >= 4 ? { pronto: true } : { pronto: false, pergunta: 'P' + c.respostas.length, numero: c.respostas.length + 1, maximo: 8 };
  const ctx = {
    document: { getElementById: id => id === 'dg-app' ? raiz : campos[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    localStorage: { getItem: k => disco.has(k) ? disco.get(k) : null, setItem: (k, v) => disco.set(k, v) },
    history, location: { hash: '' }, confirm: () => true, setTimeout, console,
    fetch: async (_, o) => { const c = JSON.parse(o.body); pedidos.push(c.acao); return { ok: true, json: async () => responder(c) }; },
    addEventListener: (t, f) => { if (t === 'popstate') popstate = f; }, matchMedia: () => ({ matches: false }),
  };
  ctx.window = ctx; vm.runInNewContext(codigo, ctx);
  return { raiz, disco, pedidos, campos,
    clicar: async id => { ouvir.click({ target: { closest: () => ({ id, dataset: {} }) } }); await espera(); },
    voltar: async () => { pos--; popstate({ state: pilha[pos].state }); await espera(); },
    adiante: async () => { pos++; popstate({ state: pilha[pos].state }); await espera(); } };
}
async function fazer(p) {
  Object.assign(p.campos, { 'dg-nome': { value: 'Crachá' }, 'dg-etapas': { value: 'Pede e recebe' } });
  await p.clicar('dg-comecar');
  for (let i = 0; i < 4; i++) { p.campos['dg-resposta'] = { value: 'R' + i }; await p.clicar('dg-responder'); }
}
const p = abrir(); await fazer(p);
const relatorios = q => q.pedidos.filter(x => x === 'relatorio').length;
assert.equal(relatorios(p), 1); assert.match(p.raiz.innerHTML, /Confira antes de usar/); assert.match(p.raiz.innerHTML, /quem assina/);
const total = p.pedidos.length;
await p.clicar('dg-refazer');                       // "Voltar às perguntas" era o que gerava de novo
assert.equal(p.pedidos.length, total); assert.match(p.raiz.innerHTML, /Ver o diagnóstico já feito/);
await p.clicar('dg-gerar'); assert.match(p.raiz.innerHTML, /dg-pdf/);
await p.voltar(); assert.match(p.raiz.innerHTML, /Ver o diagnóstico já feito/);
await p.voltar(); assert.match(p.raiz.innerHTML, /dg-avancar|dg-comecar/);
await p.clicar('dg-comecar'); assert.match(p.raiz.innerHTML, /dg-pdf/);   // nada mudou: mostra o que já existe
await p.clicar('dg-voltar-form'); 
assert.equal(p.pedidos.length, total);
const q = abrir(p.disco); assert.equal(q.pedidos.length, 0);              // reabrir a página também não chama a IA
p.campos['dg-etapas'].value = 'Pede, espera e recebe';                     // mudou o processo: aí sim, começa outro
await p.clicar('dg-comecar'); assert.equal(p.pedidos.length, total + 1); assert.match(p.raiz.innerHTML, /P0/);

// saiu no meio da geração: volta às respostas guardadas, sem gerar sozinho nem repetir pergunta
const r = abrir(); await fazer(r);
const est = JSON.parse(r.disco.get('dbia_diag'));
Object.assign(est, { fase: 'perguntas', atual: null, relatorio: null, feitoCom: undefined });
r.disco.set('dbia_diag', JSON.stringify(est));
const s = abrir(r.disco); await espera();
assert.equal(s.pedidos.length, 0); assert.match(s.raiz.innerHTML, /Suas respostas estão guardadas/);
// relatório guardado pela versão anterior
Object.assign(est, { fase: 'relatorio', relatorio: { titulo: 'Antigo', resumo: 'r', nota_geral: 3, contradicoes: ['x'] } });
r.disco.set('dbia_diag', JSON.stringify(est));
const u = abrir(r.disco); assert.match(u.raiz.innerHTML, /Antigo/); await u.clicar('dg-refazer'); await u.clicar('dg-gerar');
assert.equal(u.pedidos.length, 0); assert.match(u.raiz.innerHTML, /Antigo/);
// diagnóstico antigo avisa que o texto pode estar sem acento e só chama a IA se a pessoa pedir
const w = abrir(r.disco); assert.match(w.raiz.innerHTML, /dg-atualizar/); assert.equal(w.pedidos.length, 0);
await w.clicar('dg-atualizar'); assert.deepEqual(w.pedidos, ['relatorio']); assert.match(w.raiz.innerHTML, /D1/);
console.log('voltar: ok');
