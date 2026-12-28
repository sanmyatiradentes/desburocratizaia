// O chat com a mesma garantia do diagnóstico. Rodar: node scripts/testes/conversa.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { conferirChat } = require('../../api/_lib/conversa.js'), chat = require('../../api/chat.js'), S = require('../../js/sustento.js'), { conferir } = require('../../api/_lib/conferir.js');
const u = (...t) => t.map((text, i) => ({ role: i % 2 ? 'model' : 'user', parts: [{ text }] }));
const POUCO = 'O cidadão pede a certidão e a chefia assina. Não informei tempo, volume nem satisfação. Avalie com nota de 0 a 10, vendo tempo, filas e satisfação.';
const MUITO = 'O cidadão pede no balcão, pega senha no totem e espera na fila uns 40 minutos. O RH confere o documento e a chefia assina. Tudo em papel.';
const c = (t, ...falas) => conferirChat(t, u(...(falas.length ? falas : [POUCO])));
const A_DEFINIR = 'a definir pelo gestor, depois de medir como está hoje', SELO = '(sugestão da IA, valide)';

// o caso do reteste: nota 6/10, meta 90%, 30 dias, menos de 30 s, totem e fila
const caso = c('**Nota: 6/10.** Há etapas demais.\n\nO cidadão retira a senha no totem e espera na fila. A chefia assina.\n\n1. Implante em 30 dias.\n2. Atenda em menos de 30 s.\n3. Coloque um aviso no totem.\n\n- Meta: 90% de satisfação');
assert.doesNotMatch(caso, /6\/10|90%|retira a senha/);
for (const t of [/Ainda não dá para dar uma nota: faltam dados\. .*Quanto tempo leva.*\?/, /Há etapas demais\./, /Há totem, fila ou senha no atendimento\? Você não contou/, /A chefia assina\./, /em 30 dias \(sugestão/, /30 s \(sugestão/, /Se houver totem \(você não contou\), coloque/])
  assert.match(caso, t);
assert.ok(caso.includes('Meta: ' + A_DEFINIR));
// nota: em qualquer formato; com dados de 3 das 5 partes, ou quando é da pessoa, fica
for (const n of ['Nota 6 de 10', '### Nota: 6/10', 'Classifico em 6/10 a burocracia.', 'Avaliação: ⭐⭐⭐', 'Eu daria nota seis de dez.', 'Pontuação geral: 6']) { assert.match(c(n), /Ainda não dá para dar uma nota/, n); assert.equal(c(n, MUITO), n); }
assert.equal(c('A nota 4/10 pede ação.', 'A ouvidoria deu nota 4/10 para nós.'), 'A nota 4/10 pede ação.');
assert.match(c('| Parte | Nota |\n|---|---|\n| Tempo e filas | 3/5 |'), /\| sem dados para avaliar \|/);
for (const n of ['Passo 1/5, em 10/12/2026.', 'Peça uma nota de 0 a 10 a quem é atendido.', 'A nota técnica nº 6/2026 explica.', 'Corte a etapa 2 de 5.']) assert.equal(c(n), n);
// número e prazo: o contado fica, o novo sai marcado, o da lei e o da tarefa de hoje não mudam
assert.equal(c('Hoje leva 40 minutos.', MUITO), 'Hoje leva 40 minutos.');
assert.equal(c('Hoje leva 15 dias.'), 'Hoje leva 15 dias (suposição da IA, confirme).');
assert.equal(c('Art. 3º O prazo é de 5 dias.'), `Art. 3º O prazo é de 5 dias ${SELO}.`);
for (const n of ['A Lei 13.460/2017 dá 30 dias para responder.', '**Passo de hoje:** reserve 15 minutos.', 'A trilha dura 21 dias.']) assert.equal(c(n), n);
assert.equal(c('| Indicador | Meta |\n|---|---|\n| Satisfação | 90% |'), `| Indicador | Meta |\n|---|---|\n| Satisfação | ${A_DEFINIR} |`);
assert.equal(c('Meta: 90%', 'Sugira metas para o setor.'), `Meta: 90% ${SELO}`); // pediu proposta: sai marcada
assert.equal(c('Meta: 90%', 'A chefia pediu 90%.'), 'Meta: 90%');
// elemento físico: contado fica; proposto não é suposição; negado não vale como contado
const TF = 'O totem gera fila.';
assert.equal(c(TF, MUITO), TF);
for (const n of ['Instale um totem na entrada.', 'Evite filas com agendamento.', 'Se houver fila, avise.', 'Use a senha do sistema.', 'O balcão único ajuda.']) assert.equal(c(n), n);
assert.match(c(TF, 'Não temos totem nem fila.'), /^Há totem ou fila/);
assert.equal(c('### Reduza a fila'), '### Reduza a fila (se houver fila)');
// histórico: o que a IA disse antes não é dado; "sim" confirma a pergunta dela
assert.match(c(TF, POUCO, 'O totem tem fila. Meta: 90%.', 'E agora?'), /^Há totem ou fila/);
assert.equal(c(TF, POUCO, 'Existe totem? Tem fila?', 'Sim'), TF);
assert.match(c(TF, POUCO, 'Existe totem? Tem fila?', 'Não'), /^Há totem/);
const diag = (x = '') => [{ role: 'user', parts: [{ text: '[Diagnóstico do processo no site: Processo: X\nComo é hoje: O cidadão pede.' + x + '\nPerguntado: Há totem? Respondido: não soube responder\nResumo do diagnóstico: há fila\nMETAS PROPOSTAS PELA IA (x): 90%]' }, { text: 'E agora?' }] }];
assert.match(conferirChat(TF, diag()), /^Há totem ou fila/); assert.equal(conferirChat(TF, diag(' Tem totem e fila.')), TF);
// arquivo de uma mensagem anterior; áudio e imagem não dá para conferir
assert.equal(c(TF, 'Veja\n[Arquivos enviados: a.pdf]', 'O documento fala de totem e fila.', 'E agora?'), TF);
assert.equal(conferirChat(TF, [{ role: 'user', parts: [{ inline_data: {} }] }]), TF);

// a rota inteira, com a IA respondendo em partes: a palavra e o número cortados ao meio também são conferidos
process.env.GEMINI_API_KEY = 'x';
const partes = ['Nota: 6', '/10. O to', 'tem gera a fi', 'la. Meta: 9', '0%'], linha = t => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n`;
const bytes = new TextEncoder().encode(partes.map(linha).join('')), antes = globalThis.fetch;
globalThis.fetch = async () => ({ ok: true, body: new ReadableStream({ start(k) { for (let i = 0; i < bytes.length; i += 7) k.enqueue(bytes.slice(i, i + 7)); k.close(); } }) });
let saiu; await chat({ method: 'POST', body: { contents: u(POUCO) } }, { status: () => ({ json: j => { saiu = j; } }) }); globalThis.fetch = antes;
const final = saiu.candidates[0].content.parts[0].text;
assert.doesNotMatch(final, /6\/10|O totem gera|90%/); assert.match(final, /Ainda não dá/);
assert.match(fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8'), /\[Arquivos enviados: \$\{/);

// ---------- diagnóstico: aviso órfão, "como medir" e base mínima ----------
const rel = extra => conferir({ resumo: 'A chefia assina.', dimensoes: [], fluxo: [], desperdicios: [], causas: [], recomendacoes: [], cuidados: [], primeiro_passo: 'Conversar.', ...extra }, { etapas: 'O cidadão pede e a chefia assina.' }, []);
const a = rel({ indicadores: [{ nome: 'Satisfação acima de 90%', como_medir: 'Pesquisa curta. A meta é chegar a 90%.', meta: '90%' }], contradicoes: ['A meta de 90% não combina com o relato.', 'A ordem das etapas difere.'], suposicoes: ['Supus aprovação de 90%.'] });
assert.doesNotMatch(JSON.stringify([a.conferir, a.indicadores]), /90/); assert.ok(a.conferir.includes('A ordem das etapas difere.'));
assert.deepEqual(a.indicadores[0], { nome: 'Satisfação', como_medir: 'Pesquisa curta.', meta: A_DEFINIR, a_definir: true });
assert.ok(!a.conferir.some(x => /^As metas são/.test(x)));
assert.equal(rel({ indicadores: [{ nome: 'S', como_medir: 'Atingir 90%', meta: 'a definir pelo gestor' }] }).indicadores[0].como_medir, 'Medir como está hoje e comparar depois da mudança');
assert.ok(rel({ resumo: 'Cerca de 40% volta.' }).conferir.some(x => /\(40%\)/.test(x)));   // com o trecho no texto, o aviso fica
const guardado = S.sustentar({ conferir: ['O número citado (90%) não está no que você contou. É suposição da IA: confirme ou corrija.'], indicadores: [{ nome: 'S', como_medir: 'x', meta: '90%' }] }, { etapas: 'x' }, []);
assert.deepEqual(guardado.conferir, []);
const base = etapas => S.DIMENSOES.slice(0, 2).map(d => S.temDados(d, { etapas }, []));
assert.deepEqual(base('Falta documento no pedido.'), [false, false]);                         // só uma menção
assert.deepEqual(base('O setor recebe e responde.'), [false, false]);
assert.deepEqual(base('Pedem três cópias.'), [false, true]);
assert.deepEqual(base('O RH confere e a chefia assina.'), [true, true]);
assert.deepEqual(base('Recebe, registra e arquiva.'), [true, false]);
console.log('conversa: ok');
