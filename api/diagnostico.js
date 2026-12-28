/**
 * DesburocratizaIA — Diagnóstico de processo
 * POST {acao:'pergunta'|'relatorio', processo:{...}, respostas:[{pergunta, resposta}]}
 *  - pergunta: a IA faz a próxima pergunta (uma por vez) para entender o processo
 *  - relatorio: a IA devolve o diagnóstico estruturado (JSON), que o site mostra e transforma em PDF
 * Nada é guardado no servidor. A base legal citada no relatório é só a conferida (api/base.json):
 * o servidor descarta o que não estiver nela e põe o link oficial.
 */
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const URL_GEMINI = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const BASE = require('./base.json');
const { revisar, consertar, consertarSolto } = require('./_lib/revisao');
const { conferir } = require('./_lib/conferir');

const MAX_PERGUNTAS = 8, MIN_PERGUNTAS = 4;

const PAPEL = `Você é o DesburocratizaIA, especialista em simplificação do serviço público brasileiro (Lean, Kaizen, gestão de processos, design de serviços), criado por Sanmya Beatriz Tiradentes Leite, Lean Six Sigma Master Black Belt. Você conduz um DIAGNÓSTICO DE PROCESSO para um servidor público: primeiro entende o processo fazendo perguntas, depois entrega um diagnóstico que orienta as mudanças.
Regras: português do Brasil com acentos normais (á, ç, ã, ê…), NUNCA entidades HTML como &aacute; ou &ccedil;, linguagem simples, de colega para colega. Todo texto SEMPRE com acentos, mesmo que o servidor tenha escrito sem. Sem termos em inglês ("tempo total", não "lead time"; "roteiro de conferência", não "checklist"; "baixar", não "download"; nunca "downtime" nem "VSM") e com porcentagem em algarismo (20%). Nunca invente número de lei, decreto, artigo, acórdão ou dado. Não cite número de norma estadual ou municipal. Quando a lei diz "pode", não escreva "deve". Nunca prometa que alguém "não será punido". Quem decide é o gestor; em mudanças de alto impacto, sugira ouvir a assessoria jurídica.`;

function baseLegal() {
  return BASE.leis.map((l, i) => `[L${i}] ${l.norma}, ${l.dispositivo} — ${l.o_que_diz} LIMITE: ${l.limite}`).join('\n');
}
// a sigla em inglês fica só na página da ferramenta
const semSigla = n => n.replace(/\s*\((?:DOWNTIME|VSM)\)/g, '');
function ferramentasTrilhas() {
  return 'FERRAMENTAS DO SITE: ' + BASE.ferramentas.map(f => semSigla(f.nome)).join('; ') +
    '\nTRILHAS DE 21 DIAS: ' + BASE.trilhas.map(t => t.nome).join('; ');
}

function limpar(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }

function descreverProcesso(p, respostas) {
  const campos = [
    ['Processo', p.nome], ['Órgão / setor', p.orgao], ['Estado', p.estado], ['Quem pede / começa', p.entrada],
    ['O que entrega no final', p.saida], ['Quem participa', p.participantes], ['Como é hoje (etapas)', p.etapas],
    ['Tempo total hoje', p.tempo], ['Volume', p.volume], ['O que mais incomoda', p.incomodo],
  ];
  let t = campos.filter(c => limpar(c[1], 10)).map(c => `${c[0]}: ${limpar(c[1], 1500)}`).join('\n');
  if (respostas.length) t += '\n\nPERGUNTAS E RESPOSTAS:\n' + respostas.map((r, i) => `${i + 1}. P: ${limpar(r.pergunta, 400)}\n   R: ${limpar(r.resposta, 1500) || '(não soube responder)'}`).join('\n');
  return t;
}

const ESQ_PERGUNTA = {
  type: 'OBJECT',
  properties: {
    pronto: { type: 'BOOLEAN' },
    pergunta: { type: 'STRING' },
    por_que: { type: 'STRING' },
    exemplos: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['pronto', 'pergunta', 'por_que'],
};

const ESQ_RELATORIO = {
  type: 'OBJECT',
  properties: {
    titulo: { type: 'STRING' },
    resumo: { type: 'STRING' },
    nota_geral: { type: 'INTEGER' },
    dimensoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      nome: { type: 'STRING' }, nota: { type: 'INTEGER' }, comentario: { type: 'STRING' } }, required: ['nome', 'nota', 'comentario'] } },
    fluxo: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      etapa: { type: 'STRING' }, classe: { type: 'STRING', enum: ['agrega valor', 'necessária', 'desperdício'] }, comentario: { type: 'STRING' } },
      required: ['etapa', 'classe', 'comentario'] } },
    desperdicios: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      tipo: { type: 'STRING' }, onde: { type: 'STRING' }, efeito: { type: 'STRING' } }, required: ['tipo', 'onde', 'efeito'] } },
    causas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      problema: { type: 'STRING' }, causa_raiz: { type: 'STRING' }, perguntar: { type: 'STRING' } }, required: ['problema', 'causa_raiz', 'perguntar'] } },
    recomendacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      acao: { type: 'STRING' }, como: { type: 'STRING' }, horizonte: { type: 'STRING', enum: ['rápida', 'média', 'estrutural'] },
      impacto: { type: 'STRING', enum: ['alto', 'médio', 'baixo'] }, esforco: { type: 'STRING', enum: ['alto', 'médio', 'baixo'] },
      lei: { type: 'STRING' } }, required: ['acao', 'como', 'horizonte', 'impacto', 'esforco'] } },
    base_legal: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      ref: { type: 'STRING' }, como_ajuda: { type: 'STRING' } }, required: ['ref', 'como_ajuda'] } },
    indicadores: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      nome: { type: 'STRING' }, como_medir: { type: 'STRING' }, meta: { type: 'STRING' } }, required: ['nome', 'como_medir', 'meta'] } },
    cuidados: { type: 'ARRAY', items: { type: 'STRING' } },
    primeiro_passo: { type: 'STRING' },
    suposicoes: { type: 'ARRAY', items: { type: 'STRING' } },
    perguntas_em_aberto: { type: 'ARRAY', items: { type: 'STRING' } },
    sugestoes_site: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['titulo', 'resumo', 'nota_geral', 'dimensoes', 'fluxo', 'desperdicios', 'causas', 'recomendacoes', 'base_legal', 'indicadores', 'cuidados', 'primeiro_passo', 'suposicoes', 'perguntas_em_aberto'],
};

function promptPergunta(texto, n) {
  return `${PAPEL}

ETAPA: ENTREVISTA. Você já fez ${n} pergunta(s); pode fazer no máximo ${MAX_PERGUNTAS}.
Leia o que o servidor contou e faça A PRÓXIMA pergunta, só uma, a que mais falta para um bom diagnóstico. Cubra, ao longo da entrevista, o que ainda não estiver claro entre:
- as etapas na ordem, quem faz cada uma e quanto tempo o pedido fica parado entre elas;
- documentos, assinaturas, cópias e conferências exigidos (e se alguém sabe por que existem);
- retrabalho, devoluções, pedidos incompletos e onde acumula fila;
- sistemas usados (papel, e-mail, SEI ou similar) e redigitações;
- a norma interna que criou as exigências (portaria, instrução), se houver;
- o que o cidadão ou o setor que pede reclama, e o volume por mês;
- quem decide sobre mudar o processo.
Pergunta curta, clara, uma coisa por vez, sem jargão (se usar um termo técnico, explique). Não repita o que já foi respondido. Não afirme na pergunta algo que a pessoa não contou (sistema, fila, prazo): pergunte. Em "por_que", diga em uma frase curta por que essa informação ajuda. Em "exemplos", dê de 2 a 4 respostas curtas possíveis, para a pessoa tocar se servir (ou lista vazia se não couber).
${n >= MIN_PERGUNTAS ? 'Se já tiver informação suficiente para um diagnóstico útil, responda pronto=true (e pergunta vazia).' : 'Ainda não encerre: pronto=false.'}

O QUE O SERVIDOR CONTOU:
${texto}`;
}

function promptRelatorio(texto) {
  return `${PAPEL}

ETAPA: DIAGNÓSTICO. Com base no que o servidor contou, entregue o diagnóstico do processo. Seja concreto e fiel ao que foi dito: não invente números, prazos ou fatos; quando faltar informação, diga "a confirmar".
NÃO INVENTE A SITUAÇÃO DE HOJE: tempo de espera, tempo por etapa, fila, volume, sistema (SEI, planilha, e-mail), documento ou assinatura só entram se o servidor contou. No fluxo, só as etapas contadas. Se ele não falou de espera ou de fila, escreva "você não contou se há espera; a confirmar" em vez de afirmar que há. "Não soube responder" é informação que falta, não é um problema encontrado.

Campos:
- titulo: "Diagnóstico — <nome curto do processo>".
- resumo: 3 a 5 frases: como o processo está, o principal gargalo e o ganho esperado se as mudanças forem feitas.
- nota_geral: de 1 (muito burocrático) a 5 (enxuto), e dimensoes: exatamente estas 5, cada uma com nota de 1 a 5 e um comentário de uma frase: "Fluxo e etapas", "Exigências e documentos", "Tempo e filas", "Uso de tecnologia", "Foco em quem é atendido". Se o servidor não contou nada sobre uma delas, escreva isso no comentário, sem supor. Não cite notas no resumo.
- fluxo: as etapas de hoje, na ordem, cada uma classificada como "agrega valor", "necessária" (não agrega, mas é exigida por lei ou controle real) ou "desperdício", com comentário curto.
- desperdicios: os que aparecem, só com base no que foi contado (não fale em fila sem ele contar de espera, nem em talento não aproveitado sem ele contar isso), usando os 8 desperdícios Lean adaptados ao serviço público (espera, retrabalho/defeitos, excesso de processamento, transporte/tramitação, movimentação, estoque/fila, superprodução, talento não aproveitado).
- causas: 2 a 4 problemas com a causa raiz (pense nos 5 porquês; trate a causa, não o sintoma). Use as palavras do servidor quando a causa foi contada por ele. perguntar: uma pergunta curta que ele pode fazer a quem executa para confirmar a causa, sem afirmar nada que não foi contado.
- recomendacoes: 5 a 8 ações, das mais rápidas às estruturais. horizonte: "rápida" (até 30 dias), "média" (até 6 meses) ou "estrutural". "como": 1 a 2 frases práticas. "lei": a referência [Ln] da base que ampara a ação, se houver (só o código, ex.: "L3"), ou vazio.
- base_legal: de 2 a 6 itens SÓ da BASE LEGAL CONFERIDA abaixo, com ref = código [Ln] e "como_ajuda" = como aquele dispositivo ampara a mudança neste processo, respeitando o LIMITE. Não cite nada fora da base.
- indicadores: 3 ou 4, com como medir e meta realista; porcentagem só se o servidor deu um número de hoje para comparar, senão a meta é "a definir pelo gestor" (é uma proposta sua para o gestor validar; não escreva como se o órgão já a tivesse adotado).
- cuidados: 2 a 4 cuidados (exigências que precisam ficar por lei ou controle real, quem precisa aprovar, comunicar a equipe e o cidadão, não criar controle novo que vire burocracia).
- primeiro_passo: uma ação concreta para fazer nesta semana.
- Em recomendacoes, cuidados, primeiro_passo e no ganho do resumo, não escreva prazo, porcentagem, valor nem quantidade que o servidor não contou: escreva "a definir pelo gestor".
- suposicoes: até 4 frases curtas com o que você precisou supor sobre o processo para chegar ao diagnóstico (lista vazia se não supôs nada).
- perguntas_em_aberto: até 4 perguntas curtas sobre o que o servidor não contou e que mudaria o diagnóstico.
- sugestoes_site: até 3 nomes EXATOS de ferramentas ou trilhas do site, da lista abaixo, que ajudam neste caso.

BASE LEGAL CONFERIDA:
${baseLegal()}

${ferramentasTrilhas()}

O QUE O SERVIDOR CONTOU:
${texto}`;
}

async function gemini(prompt, esquema, maxTokens, chave, limiteMs) {
  const r = await fetch(`${URL_GEMINI}?key=${chave}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: limiteMs ? AbortSignal.timeout(limiteMs) : undefined,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: Object.assign({ temperature: 0.4, maxOutputTokens: maxTokens, responseMimeType: 'application/json' }, process.env.DIAG_SEM_ESQUEMA ? {} : { responseSchema: esquema }),
    }),
  });
  if (!r.ok) throw new Error(`IA indisponível (${r.status})`);
  const j = await r.json();
  const txt = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  return semEntidades(JSON.parse(txt));
}

// O modelo às vezes escreve "&aacute;" no lugar de "á": desfaz, em todos os textos da resposta.
const SIMBOLO = { shy: '', ordm: 'º', ordf: 'ª', ndash: '–', mdash: '—', hellip: '…', sect: '§', deg: '°', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', lt: '<', gt: '>', apos: "'", quot: '"', nbsp: ' ' };
const MARCA = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' };
function semEntidades(v) {
  if (typeof v === 'string') return v
    .replace(/&([a-zA-Z])(acute|grave|circ|tilde|uml|cedil);/g, (_, l, m) => (l + MARCA[m]).normalize('NFC'))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/g, (tudo, n) => (n in SIMBOLO ? SIMBOLO[n] : tudo)).replace(/&amp;/g, '&').normalize('NFC');
  if (Array.isArray(v)) return v.map(semEntidades);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = semEntidades(v[k]); return o; }
  return v;
}

const DIMENSOES = ['Fluxo e etapas', 'Exigências e documentos', 'Tempo e filas', 'Uso de tecnologia', 'Foco em quem é atendido'], NIVEIS = ['alto', 'médio', 'baixo'];
const semAcento = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const oficial = (v, lista) => lista.find(x => semAcento(x) === semAcento(v)) || consertar(v);

// Só fica a base legal conferida: troca o código [Ln] pela norma, dispositivo e link oficial.
function ajustarRelatorio(rel) {
  const lei = ref => {
    const m = /L?(\d+)/.exec(String(ref || '')); const l = m && BASE.leis[Number(m[1])];
    return l ? { norma: l.norma, dispositivo: l.dispositivo, link: l.link, limite: l.limite } : null;
  };
  const vistos = new Set();
  rel.base_legal = (rel.base_legal || []).map(b => { const l = lei(b.ref); return l && { ...l, como_ajuda: b.como_ajuda }; })
    .filter(b => b && !vistos.has(b.norma + b.dispositivo) && vistos.add(b.norma + b.dispositivo));
  rel.recomendacoes = (rel.recomendacoes || []).map(r => { const l = lei(r.lei); return { ...r, lei: l ? `${l.norma}, ${l.dispositivo}` : '' }; });
  const nomes = BASE.ferramentas.map(f => semSigla(f.nome)).concat(BASE.trilhas.map(t => t.nome));
  rel.sugestoes_site = (rel.sugestoes_site || []).map(n => semSigla(String(n))).filter(s => nomes.includes(s)).slice(0, 3);
  const nota = n => Math.max(1, Math.min(5, Math.round(Number(n) || 1)));
  rel.nota_geral = nota(rel.nota_geral);
  // nomes fixos: a releitura não passa por eles, então valem os nossos, com acento
  rel.dimensoes = (rel.dimensoes || []).map(d => ({ ...d, nome: oficial(d.nome, DIMENSOES), nota: nota(d.nota) }));
  rel.fluxo = (rel.fluxo || []).map(f => ({ ...f, classe: oficial(f.classe, ['agrega valor', 'necessária', 'desperdício']) }));
  rel.recomendacoes.forEach(r => { r.horizonte = oficial(r.horizonte, ['rápida', 'média', 'estrutural']); r.impacto = oficial(r.impacto, NIVEIS); r.esforco = oficial(r.esforco, NIVEIS); });
  return rel;
}

module.exports = handler;
module.exports.ajustarRelatorio = ajustarRelatorio;
async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) return res.status(500).json({ erro: 'Chave de API não configurada no servidor.' });
  const corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const p = corpo.processo || {};
  if (!limpar(p.nome, 5) || !limpar(p.etapas || p.incomodo, 5)) return res.status(400).json({ erro: 'Conte pelo menos o nome do processo e como ele é hoje.' });
  const respostas = (Array.isArray(corpo.respostas) ? corpo.respostas : []).slice(0, MAX_PERGUNTAS);
  const texto = descreverProcesso(p, respostas);
  const inicio = Date.now();
  try {
    if (corpo.acao === 'relatorio') {
      const rel = await gemini(promptRelatorio(texto), ESQ_RELATORIO, 8192, chave);
      // releitura antes de mostrar; o que sobra do limite de 60 s da função, com folga
      const pronto = await revisar(ajustarRelatorio(rel), texto, (pr, esq) => {
        const resta = Math.min(25000, 52000 - (Date.now() - inicio));
        if (resta < 4000) throw new Error('sem tempo');
        return gemini(pr, esq, 8192, chave, resta);
      });
      return res.status(200).json({ relatorio: Object.assign(conferir(pronto, p, respostas), { texto_v: 2 }) });
    }
    if (respostas.length >= MAX_PERGUNTAS) return res.status(200).json({ pronto: true });
    const q = await gemini(promptPergunta(texto, respostas.length), ESQ_PERGUNTA, 600, chave);
    const pronto = respostas.length >= MIN_PERGUNTAS && (q.pronto || !limpar(q.pergunta, 5));
    return res.status(200).json(pronto ? { pronto: true } : {
      pronto: false, pergunta: limpar(consertarSolto(q.pergunta), 400), por_que: limpar(consertarSolto(q.por_que), 300),
      exemplos: (q.exemplos || []).map(e => limpar(consertarSolto(e), 120)).filter(Boolean).slice(0, 4),
      numero: respostas.length + 1, maximo: MAX_PERGUNTAS,
    });
  } catch (e) {
    return res.status(502).json({ erro: 'Não consegui falar com a IA agora. Tente de novo em instantes.' });
  }
}
