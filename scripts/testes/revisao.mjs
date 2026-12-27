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

// ---------- reteste de 27/12/2026: diagnóstico que chega sem acento e termos em inglês ----------
const { acentuar } = createRequire(import.meta.url)('../../api/_lib/revisao.js');
c('O orgao nao tem gestao da fila de execucao', 'O órgão não tem gestão da fila de execução');
c('Reducao das copias e analise previa na pratica', 'Redução das cópias e análise prévia na prática');
c('A equipe analise o que se pratica hoje', 'A equipe analise o que se pratica hoje');          // existem sem acento: ficam
c('Ao chefe cabe a decisao; o caos some. NAO imprimir.', 'Ao chefe cabe a decisão; o caos some. NÃO imprimir.');
c('Veja www.orgao.gov.br e o e-mail apoio@orgao.gov.br', 'Veja www.orgao.gov.br e o e-mail apoio@orgao.gov.br');
c('Criar um checklist e fazer o download do modelo', 'Criar um roteiro de conferência e baixar o modelo');
c('Fazer o download do modelo', 'Baixar o modelo');
c('Os 8 desperdícios (DOWNTIME) no mapa do fluxo de valor (VSM)', 'Os 8 desperdícios no mapa do fluxo de valor');
c('Usar o VSM; reduzir o downtime do sistema', 'Usar o mapa do fluxo de valor; reduzir o tempo parado do sistema');
{ // nada muda no conteúdo já acentuado do próprio site
  const fs = await import('node:fs'); let n = 0, ex = [];
  const ver = v => { if (typeof v === 'string') { if (/^https?:|^[a-z0-9_-]+$/.test(v)) return; const r = acentuar(v); n++; if (r.n) ex.push(v.slice(0, 200) + ' => ' + r.s.slice(0, 200)); } else if (v && typeof v === 'object') Object.values(v).forEach(ver); };
  ver(JSON.parse(fs.readFileSync(new URL('../../api/base.json', import.meta.url), 'utf8')));
  for (const f of fs.readdirSync(new URL('../../conteudo/fonte/', import.meta.url))) if (f.endsWith('.json')) ver(JSON.parse(fs.readFileSync(new URL('../../conteudo/fonte/' + f, import.meta.url), 'utf8')));
  assert.deepEqual(ex, []); assert.ok(n > 500);
}
const cru = () => ({ titulo: 'Diagnostico', resumo: 'O processo e lento e nao tem gestao. A solicitacao esta parada no orgao.', primeiro_passo: 'Reunir a equipe tecnica', cuidados: ['Nao criar exigencia nova'],
  recomendacoes: [{ acao: 'Eliminar a impressao', como: 'Tramitacao digital', lei: '' }], base_legal: [], dimensoes: [], fluxo: [], causas: [], desperdicios: [], indicadores: [] });
const pedidos = [];
const relida = await revisar(cru(), '', async p => {   // a IA devolve todos os textos da sua parte
  pedidos.push(p); const [, a, b] = /textos de \[(\d+)\] a \[(\d+)\]/.exec(p).map(Number);
  return { correcoes: [...p.matchAll(/^\[(\d+)\] (.+)$/gm)].filter(m => m[1] >= a && m[1] <= b).map(m => ({ n: +m[1], texto: m[2].replace('processo e lento', 'processo é lento') })), contradicoes: [] };
});
assert.equal(pedidos.length, 2); assert.ok(relida.revisado);
assert.equal(relida.resumo, 'O processo é lento e não tem gestão. A solicitação está parada no órgão.');
const preguicosa = await revisar(cru(), '', async () => ({ correcoes: [], contradicoes: [] }));  // diz que está tudo certo
assert.ok(preguicosa.revisado === false && /não tem gestão/.test(preguicosa.resumo));
let vez = 0;
const naSegunda = await revisar(novo(), '', async () => { if (!vez++) throw new Error('cortou'); return { correcoes: [], contradicoes: [] }; });
assert.ok(naSegunda.revisado && vez === 2);
console.log('acentos: ok');
// maiúscula no começo, artigo que acompanha a troca e outros termos em inglês
c('Checklist de documentos', 'Roteiro de conferência de documentos');
c('Criar uma checklist para o protocolo', 'Criar um roteiro de conferência para o protocolo');
c('O backlog cresce e o workflow trava', 'A fila acumulada cresce e o fluxo de trabalho trava');
c('Montar um dashboard e um template', 'Montar um painel e um modelo');
console.log('termos: ok');
