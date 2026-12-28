// Caminhos por onde texto sem acento ainda chegava à tela, ao chat ou ao PDF. Rodar: node scripts/testes/acentos.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const { aceita, revisar, acentuarChat, consertarSolto } = req('../../api/_lib/revisao.js');
const diagnostico = req('../../api/diagnostico.js'), chat = req('../../api/chat.js');

// a releitura não pode tirar acento que já estava certo; ortografia antiga pode mudar
assert.ok(!aceita('O pedido está parado na prática', 'O pedido esta parado na pratica'));
assert.ok(aceita('A idéia é ouvir a equipe', 'A ideia é ouvir a equipe'));
assert.ok(aceita('A analise do pedido esta parada', 'A análise do pedido está parada'));

// um texto cru no meio de outros certos
const rel = await revisar({ resumo: 'A solicitacao esta parada e nao tem gestao.', primeiro_passo: 'Reunir a equipe técnica' }, '', async () => ({ correcoes: [], contradicoes: [] }));
assert.equal(rel.resumo, 'A solicitação está parada e não tem gestão.');
assert.equal(consertarSolto('Quem faz a conferencia da solicitacao?'), 'Quem faz a conferência da solicitação?');

// nomes fixos do diagnóstico
const a = diagnostico.ajustarRelatorio({ nota_geral: 2, dimensoes: [{ nome: 'Exigencias e documentos', nota: 2 }], fluxo: [{ classe: 'necessaria' }], recomendacoes: [{ horizonte: 'media', impacto: 'medio', esforco: 'baixo' }] });
assert.equal(a.dimensoes[0].nome, 'Exigências e documentos'); assert.equal(a.fluxo[0].classe, 'necessária');
assert.deepEqual([a.recomendacoes[0].horizonte, a.recomendacoes[0].impacto], ['média', 'médio']);

// chat: endereço, e-mail, link e nome próprio não mudam
const t = 'A solicitacao nao precisa de copia. Veja [o portal](https://www.gov.br/solicitacao/orgao) ou orgao@gov.br, da PolicIA.';
assert.equal(acentuarChat(t), 'A solicitação não precisa de cópia. Veja [o portal](https://www.gov.br/solicitacao/orgao) ou orgao@gov.br, da PolicIA.');
const responder = async (rota, corpo, resposta) => {
  const antes = globalThis.fetch, chave = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = 'teste'; globalThis.fetch = async () => resposta();
  try { return await new Promise((ok, erro) => { const res = { status(c) { this.c = c; return this; }, json(d) { ok({ c: this.c, d }); return this; } }; Promise.resolve(rota({ method: 'POST', body: corpo }, res)).catch(erro); }); }
  finally { globalThis.fetch = antes; if (chave === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = chave; }
};
const ia = x => ({ candidates: [{ content: { parts: [{ text: x }] } }] });
const r = await responder(chat, { contents: [{ role: 'user', parts: [{ text: 'Como cuidar da fila?' }] }] }, () => new Response('data: ' + JSON.stringify(ia('A gestao da fila nao e simples.')) + '\n\n'));
assert.equal(r.c, 200); assert.equal(r.d.candidates[0].content.parts[0].text, 'A gestão da fila não é simples.');
const q = await responder(diagnostico, { acao: 'pergunta', processo: { nome: 'Emissao', etapas: 'pede e recebe' } }, () => Response.json(ia(JSON.stringify({ pronto: false, pergunta: 'Quem faz a conferencia da solicitacao?', por_que: 'Ajuda.', exemplos: ['A direcao'] }))));
assert.equal(q.d.pergunta, 'Quem faz a conferência da solicitação?'); assert.deepEqual(q.d.exemplos, ['A direção']);

// PDF: acento separado da letra e letras coladas de texto copiado
const js = fs.readFileSync(new URL('../../js/diagnostico.js', import.meta.url), 'utf8');
const pdfTexto = new Function(/  function pdfTexto\(t\) \{[\s\S]*?\n  \}/.exec(js)[0] + '; return pdfTexto;')();
assert.equal(pdfTexto('Certida\u0303o \uFB01scal, 1º passo → análise'), 'Certidão fiscal, 1º passo > análise');
console.log('acentos (caminhos): ok');
