/**
 * A mesma garantia do diagnóstico, na resposta do chat (a página só recebe o texto depois de passar por aqui).
 *  - nota sem dados suficientes não aparece: no lugar vai o que falta saber (mesmo mínimo do diagnóstico, 3 das 5 partes);
 *  - número, meta e prazo que a pessoa não informou ficam "a definir pelo gestor" ou saem marcados;
 *  - totem, fila, senha e balcão que ela não contou viram pergunta, ou conselho com "se houver".
 * Vale só o que a pessoa escreveu: resposta anterior da IA não é dado, nem metas e ações do diagnóstico, que também são dela.
 */
const S = require('../../js/sustento.js');
const { oQueContou, naoContado, baixo, MARCA } = require('./conferir');
const { selarMetas, SELO } = require('./metas');
const s = t => baixo(String(t == null ? '' : t).normalize('NFC'));

// ---------- o que a pessoa contou ----------
const DIAG = /^\[Diagnóstico do processo no site:/;
const CONFIRMA = /^(?:sim|isso|exato|exatamente|correto|certo|com certeza|tem sim|temos sim)\b/;
const semLinks = t => t.replace(/\]\([^)\s]*\)/g, ']').replace(/https?:\/\/\S+/g, '');
function relato(contents) {
  const ditos = [], respostas = [];
  let antes = '', midia = false, anexo = false;
  for (const c of contents || []) {
    if (!c) continue;
    const textos = (c.parts || []).map(p => p && p.text || '');
    if (c.role === 'model') {
      const t = textos.join('\n');
      // a página não reenvia o arquivo: o que a resposta anterior tirou dele, já conferido e sem marca, continua valendo
      if (anexo) ditos.push(t.split('\n').filter(l => !/sugestão da IA|suposição da IA|a definir pelo gestor|\(se houver|você não contou/i.test(l)).join('\n'));
      antes = t; continue;
    }
    if ((c.parts || []).some(p => p && (p.inline_data || p.inlineData))) midia = true;
    anexo = /\[Áudio gravado\]|\[Arquivos enviados:|^Arquivos: /m.test(textos.join('\n'));
    for (const t of textos) {
      if (/^\[Contexto do servidor:/.test(t)) continue;
      if (!DIAG.test(t)) { ditos.push(t); continue; }
      // do diagnóstico valem só o que a pessoa preencheu e respondeu
      for (const l of t.replace(DIAG, '').split(/\n(?:Resumo do diagnóstico|Ações do plano|METAS PROPOSTAS PELA IA)/)[0].split('\n')) {
        const r = /^Perguntado: (.*?) Respondido: (.*)$/.exec(l);
        if (r) respostas.push({ pergunta: r[1], resposta: r[2] }); else ditos.push(l.replace(/^\s*(?:Processo|Órgão e setor|Estado|Quem pede ou começa|O que entrega no final|Quem participa|Como é hoje|Tempo total|Volume|O que mais incomoda): /, ''));
      }
    }
    // "sim" confirma o que a IA perguntou; qualquer outra resposta não torna a pergunta verdadeira
    const fala = textos.filter(t => !/^\[/.test(t)).join(' ').trim();
    if (CONFIRMA.test(s(fala))) for (const q of semLinks(antes).match(/[^.!?\n]+\?/g) || []) respostas.push({ pergunta: q, resposta: fala });
  }
  return { texto: ditos.join('\n'), respostas, midia };
}

// ---------- nota ----------
const N10 = '(?:\\d{1,3}(?:[.,]\\d+)?|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)';
const NOTA = [
  new RegExp(`\\b(?:notas?|pontuacao|score|grau|nivel|indice|avali\\w*|classific\\w*|pontu\\w*|maturidade)\\b(?! (?:tecnica|fiscal|de empenho|explicativa))[^.!?\\n|]{0,60}?(?<![\\d/.,])${N10}\\s*(?:/|de|em|sobre)\\s*(?:5|10|100|cinco|dez|cem)\\b(?![/\\d])`),
  new RegExp(`\\b(?:nota|pontuacao)(?: (?:geral|final|atual|media|parcial))?[\\s*_]*(?::|e|seria|=|-|–|—|de)?[\\s*_]*(?<![\\d/.,])${N10}\\b(?!\\s*(?:a|ate)\\s*\\d)(?![/\\d.,]*\\d)`),
  /(?<![\d/.,ºª°])(?<!\b(?:passo|etapa|parte|item|fase|dia|em|no|n[o.º°]*|lei|art) ?)\d{1,2}(?:[.,]\d)?\s*\/\s*(?:10|100)\b(?![/\d])/,
  /⭐{2,}|★+|\b\d(?:[.,]\d)? (?:de \d )?estrelas\b/];
const temNota = t => NOTA.some(r => r.test(t));
const PEDIDO = /^(?:[\s"'(*-]*)(?:como|quais?|que|quant\w+|onde|quando|por que|sera|devo|posso|pode\w*|consegue|quero|queria|preciso|gostaria|me|avali\w+|de|da|faca|crie|cria|monte|analise|sugira|proponha|diga|liste|escreva|elabore)\b/;
// pedir que a IA avalie "tempo, filas e satisfação" não é contar nada sobre eles
const semPedidos = t => (String(t).match(/[^.!?\n]+[.!?]*/g) || []).filter(f => { const x = s(f).trim(); return !(PEDIDO.test(x) || /\?$/.test(x)) || S.DURACAO.test(x); }).join('\n');
function partesComDados(r) {
  const p = { etapas: semPedidos(r.texto) };
  return S.DIMENSOES.filter(d => S.temDados(d, p, r.respostas));
}
function semNota(tem) {
  const faltam = S.DIMENSOES.filter(d => !tem.includes(d)).slice(0, 3).map(d => d.perguntar).join(' ');
  return `Ainda não dá para dar uma nota: faltam dados. ${faltam}`.trim();
}

// ---------- elementos que a pessoa não contou ----------
const ELEMENTOS = [['totem', /\b(?:totens|totem|quiosques?|autoatendimento)\b/, 'totem'], ['fila', /\bfilas?\b/, 'fila'],
  ['senha', /\bsenhas?\b(?! (?:d[eoa]s? )?(?:acesso|sistema|rede|usuario|gov|e-?mail|pessoal|certificado))/, 'senha'],
  ['balcão', /\bbalc(?:ao|oes)\b(?! (?:unico|virtual|digital))/, 'balc'], ['guichê', /\bguiches?\b/, 'guiche'], ['sala de espera', /\bsala de espera\b/, 'sala de espera'], ['painel de chamada', /\bpain(?:el|eis) de (?:chamada|senha)s?\b/, 'pain']];
const CRIA = '(?:cri|instal|implant|adot|coloc|coloq|disponibiliz|compr|contrat|oferec|abr|us|test|evit|preven)\\w*';
// criar um totem ou evitar fila não é dizer que existe; "aviso no totem" é
const proposto = (f, raiz) => new RegExp(`\\b(?:${CRIA}|sem|nenhum\\w*|qualquer|nova?s?|futur\\w*|criacao de|instalacao de) (?:(?!(?:n|d)[oa]s?\\b|pel[oa]s?\\b|aos?\\b)[\\w-]+ ){0,3}?${raiz}`).test(f);
const CONDICAO = /\?|\b(?:se (?:houver|existir|tiver\w*|ha|voces? tem|for)|caso (?:haja|exista|tenha\w*)|quando houver|voce (?:ainda )?nao (?:contou|informou|disse)|nao sei se|a confirmar|por exemplo|exemplos?|imagin\w+|suponha\w*|filas? (?:e|sao) (?:um|uma|o|a|desperdicio\w*))\b/;
const IMPERATIVO = /^[\s>*_\d.)#-]*(?:passo \d+[^:]*:[\s*_]*|[^:*]{0,40}:[\s*_]*)?(?:(?:nao|depois|entao|primeiro|hoje|amanha|em seguida),? )?(?!(?:para|cada|toda|onde|entre|sobre|hoje|este|esse|sempre|quase|gente|parte|base|grande|frente|sete|nove|doze|onze|treze|quinze|vinte|pele|classe)\b)(?:[a-z]{2,}(?:e|a|ie|ue)|ponha|faca|reduza|defina|meca|va|elimin\w+|reorganiz\w+)\b(?! (?:e|esta|tem|fica|sao|que|gera|chama)\b)/;
const NAO_VERBO = /^[\s>*_\d.)#-]*(?:a|o|as|os|um|uma|ha|existe\w*|no|na|quem|voce|seu|sua|fila|senha|esta|essa|muita|pessoa|equipe|chefia|recepcao|porta|entrada|espera|demora|hoje|atualmente)\b/;
const LISTA_LEAN = /\b(?:8|oito|sete|7) (?:desperdicios|tipos)\b/;
const lista = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' ou ' + l[l.length - 1] : l[0];
// "avalie com nota, vendo tempo e filas" é o pedido, não o relato
const SO_PEDIDO = /^\W*(?:avali\w+|pontu\w+|classifi\w+|(?:me )?(?:de|da) (?:uma )?nota)\b(?!.*\b(?:minhas?|nossas?|temos|tem|ha|existe)\b)/;
function contouElemento(dito, el) {
  return (dito.match(/[^.!?;\n]+/g) || []).some(f => { if (SO_PEDIDO.test(f)) return false; const m = el[1].exec(f); return m && !/\b(?:nao|nem|sem|nunca|nenhum\w*)\b(?:\s[\w-]+){0,4}\s*$/.test(f.slice(0, m.index)); });
}

// ---------- números ----------
const LEGAL = /\b(?:lei|decreto|lc|lindb|lai|lgpd|constituicao|cf|artigo|prazo legal|sumula|acordao)\b|\bart\.?\s*\d|planalto/;
const DE_ALGUEM = /\b(?:leva\w*|demora\w*|gasta\w*|perde\w*|recebe\w*|fica\w*|passa\w*|hoje|atualmente|espera\w*|volta\w*|sao|ha)\b/;
const PROPOE = /\b(?:meta|metas|objetivo|prazo|ate|em ate|reduz\w*|diminu\w*|ating\w*|alcanc\w*|acima|abaixo|superior|inferior|menos|minimo|maximo|implant\w*|cri\w*|defin\w*|test\w*|piloto|proponh\w*|sugir\w*|nos proximos|durante|dentro de)\b/;
const TAREFA = /\b(?:reserv\w*|separ\w*|dediqu\w*|tire|gast\w*|reuna|reuniao|conversa\w*|hoje|passo)\b/;
const CURTO = /(?:\d+|um|uma|dois|duas|tres|cinco|dez|quinze|vinte|trinta)\s*(?:minutos?|min|hora|horas)\b/;
const NOSSO = /\b(?:trilhas?|21 dias|5 porques|cinco porques|5s|8 desperdicios)\b/;
const ABREVIADO = /(?<![\w,.])(\d+(?:[.,]\d+)?)\s*(seg|min|h|s)\b/g, INTEIRO = { seg: 'segundos', s: 'segundos', min: 'minutos', h: 'horas' };
function numeroNovo(f, dito) {
  const x = s(f), corpo = x.replace(/^\W*(?:art\.?|artigo)\s*\d+\S*/, ''); // "Art. 3º" no começo é da minuta, não de uma lei
  if (LEGAL.test(corpo) || NOSSO.test(x) || TAREFA.test(x) && CURTO.test(x) && !/\bmetas?\b/.test(x)) return false;
  return naoContado(f.replace(ABREVIADO, (_, n, u) => `${n} ${INTEIRO[u]}`), dito).some(a => a.tipo === 'tempo' || a.tipo === 'numero');
}
const marcar = (f, m) => f.replace(/\s*([.!?:;]*)([*_"”]*)(\s*)$/, (_, p, a, e) => /[:]$/.test(p) ? `${a} (${m})${p}${e}` : `${a && !p ? a : ''} (${m})${p}${a && p ? a : ''}${e}`);

const FRASES = /[^.!?]+(?:[.!?](?![\s*_"”)]|$)[^.!?]*)*[.!?]*[*_"”)]*\s*/g;
const ABREV = /\b(?:art|arts|n|inc|sr|sra|dr|dra|ex|etc|pág|p)\.\s*$/i;
function frases(t) {
  const l = [];
  for (const f of t.match(FRASES) || [t]) if (l.length && (ABREV.test(l[l.length - 1]) || /^\s*\d+\.\s*$/.test(l[l.length - 1]))) l[l.length - 1] += f; else l.push(f);
  return l;
}
const PREFIXO = /^(\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)?)([\s\S]*)$/;

function conferirChat(resposta, contents) {
  const texto = String(resposta || ''), r = relato(contents);
  if (r.midia || !texto) return selarMetas(texto, r.texto + ' ' + r.respostas.map(x => x.resposta).join(' ')); // em áudio e imagem o código não sabe o que foi contado
  const confirmadas = r.respostas.map(x => (CONFIRMA.test(s(x.resposta)) ? x.pergunta + ' ' : '') + x.resposta).join('\n');
  const tudo = r.texto + '\n' + confirmadas, ditoS = s(tudo);
  const dito = oQueContou({ etapas: ditoS.replace(ABREVIADO, (_, n, u) => `${n} ${INTEIRO[u]}`) }, r.respostas);
  const numerosDitos = [...dito.numeros].join(' ') + ' ' + ditoS, faltam = ELEMENTOS.filter(e => !contouElemento(ditoS, e));
  const tem = partesComDados(r), porcento = /\d\s*(?:%|por cento)/.test(ditoS), pediuMeta = /\b(?:propo\w*|suger\w*|sugir\w*|sugest\w*|exemplos? de) (?:[\w-]+ ){0,4}(?:metas?|prazos?|indicador\w*)\b/.test(ditoS);
  const duracao = S.DURACAO.test(ditoS);
  let avisouNota = false, coluna = -1, codigo = false; const perguntados = new Set();

  const notaVale = f => {
    const m = NOTA.map(x => x.exec(f)).find(Boolean), n = m && (m[0].match(/\d+(?:[.,]\d+)?/g) || []);
    if (n && n.length && n.every(k => new RegExp(`(?<![\\d.,])${k.replace('.', '\\.')}(?![\\d.,])`).test(ditoS)) && temNota(ditoS)) return true; // a nota é da pessoa
    const partes = S.DIMENSOES.filter(d => s(f).includes(s(d.nome)));
    return partes.length ? partes.every(d => tem.includes(d)) : tem.length >= S.MINIMO;
  };
  const achar = f => faltam.filter(e => e[1].test(f) && !proposto(f, e[2]));

  // frase corrida, item de lista ou célula: devolve o texto conferido ('' tira a frase)
  function tratar(f, onde) {
    let x = s(f);
    if (temNota(x) && !/\bmetas?\b[^.]*\bnota\b/.test(x) && !notaVale(x)) {
      if (onde === 'celula') return 'sem dados para avaliar';
      const meta = /\bmetas?\b/.test(x) ? ' A meta fica a definir pelo gestor, depois de medir como está hoje.' : '';
      if (avisouNota) return meta.trim() && meta.trim() + ' ';
      avisouNota = true; return semNota(tem) + meta + ' ';
    }
    const el = LISTA_LEAN.test(x) || CONDICAO.test(x) ? [] : achar(x);
    if (el.length) {
      const nomes = lista(el.map(e => e[0])), curto = onde !== 'frase' || !/[.!?][*_"”)]*\s*$/.test(f) && x.trim().split(' ').length < 9;
      const semRotulo = x.replace(/^\s*\*\*[^*]+\*\*:?\s*/, ''), comRotulo = semRotulo !== x, manda = IMPERATIVO.test(semRotulo) && !NAO_VERBO.test(semRotulo);
      if (curto || comRotulo && !manda) f = marcar(f, `se houver ${nomes}`);
      else if (manda) f = f.replace(/^(\s*(?:\*\*[^*]+\*\*:?\s*|[^:.]{0,40}:\s+)?)([*_"“]*)(\p{L})/u, (_, a, b, c) => `${a}${b}Se houver ${nomes} (você não contou), ${c.toLowerCase()}`);
      else {
        const novos = el.filter(e => !perguntados.has(e[0])); novos.forEach(e => perguntados.add(e[0]));
        if (!novos.length) return '';
        return `Há ${lista(novos.map(e => e[0]))} no atendimento? Você não contou, então confirme antes de seguir. `;
      }
    }
    if (!/sugestão da IA|suposição da IA/i.test(f) && numeroNovo(f, dito)) { x = s(f); f = marcar(f, DE_ALGUEM.test(x) && !PROPOE.test(x) ? MARCA : SELO); }
    return f;
  }
  // porcentagem proposta fica (marcada) se a pessoa contou alguma porcentagem de hoje para comparar
  const semBase = (nome, v) => !(porcento && /%|por cento/.test(v)) && S.metaSemBase({ nome, meta: v.replace(ABREVIADO, (_, n, u) => `${n} ${INTEIRO[u]}`) }, numerosDitos, duracao);
  // "Meta: 90%": sem número de hoje para comparar, quem define é o gestor
  function rotuloMeta(l) {
    if (pediuMeta) return l;
    return l.replace(/((?:^|[\s*_(])metas?(?:\s+(?:de|do|da|para)\s+[^:|\n]{1,40}|\s+\p{L}+)?[*_]*\s*:[*_]*\s*)([^\n|]+)/iu, (t, a, v) => {
      if (/a definir/i.test(v) || !semBase('', v)) return t;
      return `${a}${S.META_A_DEFINIR}.`;
    });
  }

  const saida = [];
  for (let linha of texto.split('\n')) {
    if (/^\s*```/.test(linha)) { codigo = !codigo; saida.push(linha); continue; }
    if (/^\s*\|/.test(linha)) {
      const c = linha.split('|');
      if (/^[\s|:-]+$/.test(linha)) { saida.push(linha); continue; }
      if (coluna < 0) { const i = c.findIndex(p => /\bmetas?\b/.test(s(p))); coluna = i > 0 && !/\d/.test(c[i]) ? i : 0; if (coluna) { saida.push(linha); continue; } }
      const linhaNota = c.some(p => S.DIMENSOES.some(d => s(p).includes(s(d.nome)))) ? S.DIMENSOES.filter(d => s(linha).includes(s(d.nome))) : null;
      saida.push(c.map((p, i) => {
        if (!p.trim()) return p;
        if (i === coluna) return !pediuMeta && semBase(c[1], p) ? ` ${S.META_A_DEFINIR} ` : p;
        if (linhaNota && /^[\s*_]*\d(?:[.,]\d)?(?:\s*(?:\/|de)\s*(?:5|10))?[\s*_]*$/.test(p) && !linhaNota.every(d => tem.includes(d))) return ' sem dados para avaliar ';
        return ` ${tratar(p.trim(), 'celula').trim()} `;
      }).join('|'));
      continue;
    }
    coluna = -1;
    if (!linha.trim()) { saida.push(linha); continue; }
    const antes = linha; linha = rotuloMeta(linha);
    const [, pre, resto] = PREFIXO.exec(linha), titulo = /#/.test(pre);
    // artigo de minuta não vira pergunta: ganha "(se houver...)"
    const onde = titulo || codigo || /^\W*(?:art\.?|artigo|§|paragrafo)\s*(?:\d|unico)/.test(s(resto)) ? 'trecho' : 'frase';
    if (titulo && temNota(s(resto)) && !notaVale(s(resto))) {
      saida.push(`${pre}Nota: sem dados para avaliar`); if (!avisouNota) { avisouNota = true; saida.push('', semNota(tem)); } continue;
    }
    let novo = frases(resto).map(f => tratar(f, onde)).join('').trimEnd();
    if ((novo.match(/\*\*/g) || []).length % 2 && !((resto.match(/\*\*/g) || []).length % 2)) novo = novo.replace(/\*\*/g, ''); // a frase tirada levou metade do negrito
    if (novo.trim()) saida.push(pre + novo); else if (!antes.trim()) saida.push(antes);
  }
  return selarMetas(saida.join('\n').replace(/\n{3,}/g, '\n\n'), numerosDitos);
}

module.exports = { conferirChat, relato };
