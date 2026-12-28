/**
 * O que a pessoa não contou não pode aparecer no diagnóstico como fato.
 * A instrução pede isso à IA, mas quem garante é o código: tempo, quantidade, porcentagem, fila/espera e sistema
 * que não estão no que a pessoa contou saem marcados "(suposição da IA, confirme)" e entram em "Confira antes de usar".
 * O que falta saber vira pergunta. Metas ficam de fora: já têm selo próprio na tela e no PDF.
 */
const { sustentar, separar, semOrfaos } = require('../../js/sustento.js'); // o mesmo código da página
const MARCA = 'suposição da IA, confirme';
const simples = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const POR_EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90 };
const N = `\\d+(?:[.,]\\d+)?|${Object.keys(POR_EXTENSO).join('|')}`;
const valor = n => POR_EXTENSO[n] || Number(n.replace(/\.(?=\d{3})/g, '').replace(',', '.'));
const DEZENAS = new RegExp('\\b(vinte|trinta|quarenta|cinquenta|sessenta|noventa) e (um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)\\b', 'g');
// mesmo tamanho do original ("vinte e cinco" vira "25" e espaços): a posição achada aqui serve para copiar o trecho com acento
const baixo = t => simples(t).toLowerCase().replace(DEZENAS, (tudo, d, u) => String(POR_EXTENSO[d] + POR_EXTENSO[u]).padEnd(tudo.length));
const HORAS = { segundo: 1 / 3600, minuto: 1 / 60, hora: 1, dia: 24, semana: 168, mes: 720, ano: 8640 };
const PRAZO = new RegExp(`(?<![\\w,.])(${N})(?:\\s*(?:a|ou|e|ate|-|–)\\s*(${N}))?\\s*(segundo|minuto|hora|dia|semana|mes|ano)(?:s|es)?\\b`, 'g');
const QUANTIA = /(?<![\w,.])(\d+(?:[.,]\d+)?)\s*(%|pedidos?|processos?|solicitac(?:ao|oes)|requerimentos?|documentos?|certid(?:ao|oes)|servidores?|pessoas?|atendimentos?)/g;

const FILA = /\b(filas?|esperas?|esperam|aguard\w+|parad[oa]s?|represad\w*|acumul\w+|ocios\w+)\b/;
const NAO_E_FILA = /\b(se espera|espera-se|esperas? (?:que|receber|reduzir)|esperam (?:que|receber))\b/g;
const CONTOU_FILA = /\b(filas?|esper\w+|aguard\w+|parad\w+|para na|acumul\w+|represad\w*|demor\w+|atras\w+|pilhas?|empilh\w+|trav\w+|gargalos?|lent\w+|backlog)\b/;
const SISTEMA = /\b(sistemas?|softwares?|aplicativos?|planilhas?|excel|e-?mails?|whats ?app)\b/g;
const CONTOU_SISTEMA = /\b(sistemas?|softwares?|aplicativos?|plataformas?|portal|digital|on-?line|eletronic\w+)\b/;
const NOMEADOS = /\b(SEI|SIGED|SAJ|SAPIENS|SIAFI|SIAPE|SIGEPE|SUPER\.GOV|1Doc|e-Protocolo)\b/g; // com maiúsculas: "sei" também é verbo
// a frase já diz que não sabe: não é invenção
const ASSUME = /\ba confirmar\b|\bconfirme\b|suposicao|\bnao (?:foi |foram |ha )?(?:inform|cont|diss|soub|sab|dad)\w*|\bfalta (?:saber|informar|confirmar)|\bsem informacao/i;

/** O que a pessoa contou. A pergunta da IA só vale como dito se a resposta não a nega; os números dela, só se a resposta confirma. */
function oQueContou(processo, respostas) {
  // "tempo de espera não foi informado" não é contar que há espera
  const vale = v => { const x = separar(v); return x.falta ? x.tem : String(v); };
  const base = Object.values(processo || {}).filter(v => typeof v === 'string').map(vale).join('\n');
  let texto = base, comNumero = base;
  for (const r of respostas || []) {
    const resp = vale(r && r.resposta || '').trim(), s = simples(resp).toLowerCase();
    if (!resp || /^nao sei\b/.test(s)) continue;
    const nega = /^(nao|nenhum|nunca|nada)\b/.test(s), confirma = /^(sim|isso|exato|correto|certo)\b/.test(s);
    texto += '\n' + (nega ? '' : `${r.pergunta || ''} `) + resp;
    comNumero += '\n' + (confirma ? `${r.pergunta || ''} ` : '') + resp;
  }
  const t = simples(texto), n = baixo(comNumero);
  return { t: t.toLowerCase(), prazos: new Set(prazos(n).map(p => p.h)), numeros: new Set((n.match(new RegExp(`(?<![\\w])(?:${N})(?![\\w])`, 'g')) || []).map(valor)) };
}
function prazos(t) {
  // "um segundo servidor confere": aí "segundo" é ordem, não tempo
  return [...t.matchAll(PRAZO)].filter(m => !(m[3] === 'segundo' && /^(?:um|uma)$/.test(m[1]))).flatMap(m => [m[1], m[2]].filter(Boolean).map(x => ({ h: Math.round(valor(x) * HORAS[m[3]] * 3600) / 3600, i: m.index, n: m[0].length })));
}

/** Lista do que a frase afirma e a pessoa não contou: [{tipo, trecho}] */
function naoContado(frase, dito, soNomeados) {
  frase = String(frase == null ? '' : frase).normalize('NFC');
  const puro = simples(frase), s = baixo(frase), achados = [];
  // o trecho vai para "Confira antes de usar": sai da frase como foi escrita, não da cópia sem acento usada para comparar
  const como = (i, n) => frase.slice(i, i + n).replace(/\s+/g, ' ').trim().toLowerCase();
  if (ASSUME.test(s)) return achados;
  for (const m of puro.matchAll(NOMEADOS)) {
    const nome = m[1].toLowerCase().replace('.', '\\.');
    if (!new RegExp(`(?<!\\b(?:nao|eu|so|que) )\\b${nome}\\b`).test(dito.t)) achados.push({ tipo: 'sistema', trecho: m[1] });
  }
  if (soNomeados) { // proposta pode ter prazo e ferramenta nova, mas não uma porcentagem que ninguém informou
    for (const m of s.matchAll(QUANTIA)) if (m[2] === '%' && !dito.numeros.has(valor(m[1]))) achados.push({ tipo: 'numero', trecho: como(m.index, m[0].length) });
    return achados;
  }
  if (!/\b(lei|decreto|lc)\s+(?:n\S*\s+)?\d/.test(s)) {
    for (const p of prazos(s)) if (!dito.prazos.has(p.h)) achados.push({ tipo: 'tempo', trecho: como(p.i, p.n) });
    for (const m of s.matchAll(QUANTIA)) if (!dito.numeros.has(valor(m[1])) && !/^\s*lean/.test(s.slice(m.index + m[0].length))) achados.push({ tipo: 'numero', trecho: como(m.index, m[0].length) });
  }
  const f = FILA.exec(s.replace(NAO_E_FILA, t => ' '.repeat(t.length)));
  if (f && !CONTOU_FILA.test(dito.t)) achados.push({ tipo: 'fila', trecho: como(f.index, f[0].length) });
  for (const m of s.matchAll(SISTEMA)) {
    const raiz = m[1].replace(/s$/, '').replace(/^e-?mail$/, 'e-?mail').replace(/^whats ?app$/, 'whats ?app|zap');
    const contou = /^(sistema|software|aplicativo)$/.test(raiz) ? CONTOU_SISTEMA.test(dito.t) || /\b(planilhas?|excel|e-?mails?|siged|siafi)\b/.test(dito.t) || /(?<!\b(?:nao|eu|so|que) )\bsei\b/.test(dito.t)
      : new RegExp(`\\b(?:${raiz === 'excel' || raiz === 'planilha' ? 'excel|planilha' : raiz})`).test(dito.t);
    if (!contou) achados.push({ tipo: 'sistema', trecho: como(m.index, m[0].length) });
  }
  return achados;
}

const FRASES = /[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g;
const marcar = frase => frase.replace(/\s*([.!?]*)(\s*)$/, (_, p, e) => ` (${MARCA})${p}${e}`);

// Campos que descrevem a situação de hoje: [lista, campos lidos, campo que recebe a marca quando o lido é só um nome curto]
const HOJE = [['dimensoes', ['comentario']], ['fluxo', ['etapa', 'comentario'], 'comentario'], ['desperdicios', ['tipo', 'onde', 'efeito'], 'onde'], ['causas', ['problema', 'causa_raiz'], 'causa_raiz']];
const NOME_CURTO = new Set(['etapa', 'tipo', 'problema']);
const AVISO = {
  tempo: 'O tempo de hoje citado (%) não está no que você contou.', numero: 'O número citado (%) não está no que você contou.',
  fila: 'O diagnóstico fala em fila ou espera, e você não contou isso.', sistema: 'O diagnóstico cita sistema ou ferramenta (%) que você não contou.',
};

function conferir(rel, processo, respostas) {
  const dito = oQueContou(processo, respostas), achados = [];
  // a pergunta sobre a causa não pode trazer um fato que a pessoa não contou: aí vale a pergunta padrão
  for (const c of rel.causas || []) if (naoContado(c.perguntar, dito).length) c.perguntar = '';
  sustentar(rel, processo, respostas); // nota sem dados e causa que não veio do relato
  const tratar = (o, k, soNomeados, destino) => {
    if (typeof o[k] !== 'string') return;
    if (destino && destino !== k) {
      const a = naoContado(o[k], dito, soNomeados);
      achados.push(...a);
      if (a.length && typeof o[destino] === 'string' && !o[destino].includes(MARCA)) o[destino] = marcar(o[destino]);
      return;
    }
    o[k] = (o[k].match(FRASES) || [o[k]]).map(f => {
      const a = naoContado(f, dito, soNomeados);
      achados.push(...a);
      return a.length ? marcar(f) : f;
    }).join('');
  };
  tratar(rel, 'resumo');
  // o campo que pode receber a marca do nome curto é lido primeiro: a marca não pode esconder o que ele mesmo inventa
  for (const [lista, campos, destino] of HOJE) for (const it of rel[lista] || []) {
    if (it.sem_dados) continue;
    for (const k of campos.filter(c => !NOME_CURTO.has(c))) tratar(it, k);
    for (const k of campos.filter(c => NOME_CURTO.has(c))) tratar(it, k, false, destino);
  }
  // recomendação pode propor ferramenta nova; só não pode supor que o órgão já usa um sistema pelo nome
  for (const r of rel.recomendacoes || []) { tratar(r, 'como', true); tratar(r, 'acao', true, 'como'); }
  tratar(rel, 'primeiro_passo', true);
  for (const x of rel.indicadores || []) { tratar(x, 'como_medir', true); tratar(x, 'nome', true, 'como_medir'); }

  const avisos = Object.keys(AVISO).map(tipo => {
    const t = [...new Set(achados.filter(a => a.tipo === tipo).map(a => a.trecho))].slice(0, 4).join(', ');
    return t && `${AVISO[tipo].replace('%', t)} É suposição da IA: confirme ou corrija.`;
  }).filter(Boolean);
  const lista = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 300));
  const perguntas = lista(rel.perguntas_em_aberto).slice(0, 4);
  if (!dito.prazos.size && !perguntas.some(p => /tempo|dias|prazo|demora/i.test(p))) perguntas.unshift('Quanto tempo o processo leva hoje, do pedido à entrega?');
  const semNota = (rel.conferir || []).slice(0, (rel.dimensoes || []).some(d => d.sem_dados) ? 1 : 0); // aviso posto por sustentar()
  rel.conferir = [...semNota, ...lista(rel.contradicoes), ...avisos, ...lista(rel.suposicoes).slice(0, 4).map(s => `Suposição da IA: ${s}`), ...perguntas.map(p => `Falta saber: ${p}`)];
  if ((rel.indicadores || []).some(x => !x.a_definir)) rel.conferir.push('As metas são sugestão da IA. O gestor precisa validar antes de adotar.');
  delete rel.suposicoes; delete rel.perguntas_em_aberto;
  return semOrfaos(rel, processo, respostas); // a meta trocada por "a definir" não deixa aviso falando dela
}

module.exports = { conferir, oQueContou, naoContado, prazos, baixo, MARCA };
