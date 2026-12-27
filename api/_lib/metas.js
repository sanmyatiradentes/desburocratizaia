/**
 * Meta com número que a IA propôs sai marcada: "(sugestão da IA, valide)".
 * Não depende de a IA obedecer ao pedido: o texto é conferido aqui, linha a linha.
 * Se todos os números da linha já foram ditos pela pessoa, a meta é dela e fica sem o selo.
 */
const SELO = 'sugestão da IA, valide';
const META = /(^|[^\p{L}])metas?(?=[^\p{L}]|$)/iu;
const numeros = t => (String(t).match(/\d+(?:[.,]\d+)*/g) || []);

// número de lei, de artigo, de lista e de passo não é meta
const semNumeracao = t => t.replace(/^[\s>*-]*\d+[.)]\s/, '')
  .replace(/(^|[^\p{L}])(?:lei|decreto|decreto-lei|lc|portaria|resolu[çc][ãa]o|arts?|artigos?|passo|etapa|fase|parte|item)\.?\s*(?:complementar\s*)?(?:n[º°.]*\s*)?\d[\d.]*(?:\/\d+)?\s*[ºª°]?/giu, '$1');

function selarMetas(texto, dito) {
  const ditos = new Set(numeros(dito));
  const precisa = t => {
    const n = numeros(t);
    return n.length > 0 && !/sugest[ãa]o da IA/i.test(t) && !n.every(x => ditos.has(x));
  };
  let coluna = -1; // coluna "Meta" da tabela em que estamos
  return String(texto || '').split('\n').map(linha => {
    if (/^\s*\|/.test(linha)) {
      const partes = linha.split('|');
      if (coluna < 0) {
        const c = partes.findIndex(p => META.test(p));
        if (c > 0 && !/\d/.test(partes[c])) { coluna = c; return linha; }
      }
      if (/^[\s|:-]+$/.test(linha)) return linha;
      const alvo = coluna > 0 ? coluna : META.test(linha) ? partes.length - 2 : -1;
      if (alvo > 0 && partes[alvo] != null && precisa(partes[alvo])) partes[alvo] = `${partes[alvo].trimEnd()} (${SELO}) `;
      return partes.join('|');
    }
    coluna = -1;
    if (/^\s*#/.test(linha) || !META.test(linha) || !precisa(semNumeracao(linha))) return linha;
    return `${linha.trimEnd()} (${SELO})`;
  }).join('\n');
}

module.exports = { selarMetas, SELO };
