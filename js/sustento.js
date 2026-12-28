/* DesburocratizaIA — nota e causa só com base no que a pessoa contou.
 * Usado pelo servidor (api/_lib/conferir.js) e pela página, que também passa por aqui o diagnóstico já guardado no aparelho.
 *  - dimensão sem nada que a sustente fica sem nota: "sem dados para avaliar", fora da média, da tela e do PDF;
 *  - causa que não está no que a pessoa contou vira "possível causa, a confirmar", com o que perguntar.
 * Passar duas vezes pelo mesmo diagnóstico dá o mesmo resultado. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(); else raiz.dbiaSustento = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SEM_DADOS = 'sem dados para avaliar', POSSIVEL = 'possível causa, a confirmar';
  var PERGUNTA_CAUSA = 'Quem faz o trabalho confirma que é por isso? Que caso recente mostra?';
  var MINIMO = 3; // a nota geral só sai quando a maioria das 5 dimensões tem dados
  function simples(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  // "não sei", "-", "?" e parecidos: falta a informação
  var NAO_SABE = /^(?:eu |a gente |ainda |infelizmente |acho que )*(?:nao (?:sei|soube|sabemos|sabe|lembro|tenho (?:certeza|ideia|esse|essa|como|informac\w*|os? dados?)|faco ideia|informad\w*|se aplica)|sem (?:informac\w*|dados?|ideia)|desconhec\w*|ignoro|nenhuma ideia|prefiro nao|pular|n\/?a$|\W*$)/;
  function sabe(v) { var s = simples(v); return !!s && !NAO_SABE.test(s); }
  var NEGA = /^(nao|nenhum|nenhuma|nunca|nada)\b/, CONFIRMA = /^(sim|isso|exato|exatamente|correto|certo|com certeza)\b/;

  var ACAO = /\b(?:ped|solicit|requer|receb|cheg|mand|envi|encaminh|remet|assin|confer|analis|verific|digit|registr|cadastr|protocol|imprim|preench|despach|aprov|autoriz|devolv|volt|entreg|busc|retir|emit|arquiv|carimb|public|junt|anex|avali|decid|pag|agend|atend|separ|calcul|elabor|faz|vai|passa|abr|valid|distribu|libera|consult|liga|avis|lanc|empenh|liquid|cota)\w*/g;
  var QUEM = /\b(?:cidada\w*|usuari\w*|client\w*|requerente\w*|solicitante\w*|interessad\w*|servidor\w*|alun\w*|pacient\w*|contribuint\w*|famili\w*|morador\w*|empresas?|fornecedor\w*|populac\w*|pessoas?|quem (?:pede|solicita|precisa|e atendido))\b/;
  var VIVE = /\b(?:reclam\w*|queix\w*|esper\w*|demor\w*|precisa\w*|volta\w*|busca\w*|retira\w*|liga\w*|avis\w*|acompanh\w*|presencial\w*|balcao|atendid\w*|nao (?:sabe|entende|consegue)|perde\w*|desist\w*)\b/;
  function frases(t) { return simples(t).split(/[.!?;\n]+/).map(function (f) { return f.trim(); }).filter(Boolean); }

  // sustenta: o que foi contado fala disso. pergunta: a pergunta da IA era sobre isso, e a pessoa respondeu.
  var DIMENSOES = [
    { nome: 'Fluxo e etapas', perguntar: 'Quais são as etapas, na ordem, e quem faz cada uma?',
      sustenta: function (t) { var a = t.match(ACAO) || []; return a.length > 1 || a.length === 1 && t.split(/[,;.]| e | depois | entao /).filter(function (x) { return x.trim(); }).length > 1; },
      pergunta: /\b(?:etapas?|passo a passo|passos|quem faz|o que acontece|logo depois|em seguida)\b/ },
    { nome: 'Exigências e documentos', perguntar: 'Que documentos, assinaturas e conferências são exigidos?',
      sustenta: function (t) { return /\b(?:documento\w*|documentac\w*|assin\w*|copias?|carimb\w*|formulari\w*|requeriment\w*|comprovante\w*|certido\w*|certidao|autentica\w*|conferenci\w*|confere\w*|conferir|exig\w*|portarias?|instruc(?:ao|oes) normativas?|normas?|parecer\w*|laudos?|oficios?|anexos?|declarac\w*|firma|papelada)\b/.test(t); },
      pergunta: /\b(?:quais|que|quantos|quantas|algum\w*|precisa\w*|exig\w*|pede\w*|existe\w*|ha|quem)\b[^?]{0,40}\b(?:document\w*|assin\w*|copias?|exig\w*|conferenc\w*|confere\w*|formular\w*|normas?|portarias?)/ },
    { nome: 'Tempo e filas', perguntar: 'Quanto tempo leva do pedido à entrega e onde o pedido fica parado?',
      sustenta: function (t) { return /\b(?:minutos?|horas?|dias?|semanas?|mes(?:es)?|anos?)\b/.test(t.replace(/\b(?:por|ao|cada|todo) (?:dia|mes|semana|ano)\b/g, '').replace(/\b\w+ vez(?:es)? (?:por|ao|na) \w+/g, '')) || /\b(?:filas?|espera\w*|aguard\w*|parad[oa]s?|acumul\w*|represad\w*|demor\w*|atras\w*|empilh\w*|trav\w*|gargalos?|lent[oa]s?|rapid[oa]s?|na hora|imediat\w*)\b/.test(t); },
      pergunta: /\b(?:quanto tempo|quantos dias|prazos?|demor\w*|filas?|parad[oa]s?|acumul\w*|esper\w*|atras\w*)\b/ },
    { nome: 'Uso de tecnologia', perguntar: 'O que é feito em papel, em planilha, por e-mail ou em sistema?',
      sustenta: function (t) { return /\b(?:sistemas?|softwares?|aplicativos?|plataformas?|portal|site|digital|digitaliz\w*|digita\w*|on-?line|internet|eletronic\w*|planilhas?|excel|e-?mails?|whats ?app|zap|papel|papeis|papelada|impress\w*|imprim\w*|manual|manualmente|a mao|caderno|livro|computador\w*|siged|siafi|siape|sigepe|saj|1doc|e-protocolo)\b/.test(t) || /\b(?:no|pelo|do|ao|usa(?:mos)?|via|o|tem(?:os)?) sei\b/.test(t) || /^sei[.!]?$/.test(t); },
      pergunta: /\b(?:sistemas?|planilhas?|papel|e-?mails?|digita\w*|eletronic\w*|tecnologi\w*|aplicativos?|on-?line|redigita\w*)\b/ },
    { nome: 'Foco em quem é atendido', perguntar: 'O que quem é atendido mais reclama e como fica sabendo do andamento?',
      sustenta: function (t) { return /\b(?:reclam\w*|queix\w*|satisf\w*|insatisf\w*|ouvidoria|elogi\w*)\b/.test(t) || frases(t).some(function (f) { return QUEM.test(f) && VIVE.test(f); }); },
      pergunta: /\b(?:reclam\w*|queix\w*|satisf\w*|insatisf\w*|elogi\w*|fica sabendo|acompanha\w*|avisad\w*)\b/ }
  ];

  // Nome do processo, órgão, estado e entrega não dizem como o processo funciona: não sustentam nota.
  var FALAM = ['entrada', 'participantes', 'etapas', 'tempo', 'volume', 'incomodo'];
  function respondidas(respostas) { return (respostas || []).filter(function (r) { return r && sabe(r.resposta); }); }
  function temDados(dim, processo, respostas) {
    var p = processo || {};
    if (dim === DIMENSOES[2] && sabe(p.tempo) && /\d|\b(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze|vinte|trinta)\b|\w{5,}/.test(simples(p.tempo))) return true;
    var fala = FALAM.filter(function (c) { return sabe(p[c]) && !(dim === DIMENSOES[0] && c !== 'etapas'); });
    if (fala.some(function (c) { return dim.sustenta(simples(p[c])); })) return true;
    return respondidas(respostas).some(function (r) { return dim.pergunta.test(simples(r.pergunta)) || dim.sustenta(simples(r.resposta)); });
  }

  // ---------- causas ----------
  var VAZIAS = /^(?:para|pela|pelo|pelas|pelos|como|mais|menos|muito|muita|muitos|muitas|cada|isso|esse|essa|este|esta|estes|estas|entre|sobre|quando|onde|porque|pois|sao|estao|esta|foram|sido|tem|uma|dos|das|nos|nas|com|que|por|seu|sua|seus|suas|todo|toda|todos|todas|processo|processos|pedido|pedidos|causa|devido|falta|ausencia|existe|haver|fazer|feito|feita|ser|ter|nao|sem|nunca|nem|suposicao|confirme|setor|orgao)$/;
  function raizes(t) {
    var v = {};
    (simples(t).replace(/\(suposicao da ia, confirme\)/g, '').match(/[a-z]{3,}/g) || []).forEach(function (p) { if (!VAZIAS.test(p)) v[p.length > 5 ? p.slice(0, 5) : p.replace(/s$/, '')] = 1; });
    return Object.keys(v);
  }
  // "não centraliza" não sustenta "centraliza"; "falta documento" não vem de "entrega o documento"
  function negada(t) { return /\b(?:nao|sem|nunca|nem|nenhum\w*)\b/.test(simples(t)); }
  function falta(t) { return /\b(?:falta\w*|ausencia|sem|nao)\b/.test(simples(t)); }
  // cada frase contada, em separado: juntar palavras de frases diferentes faria uma causa nova parecer contada
  function contadas(processo, respostas) {
    var p = processo || {}, l = [];
    ['participantes', 'etapas', 'tempo', 'volume', 'incomodo'].forEach(function (c) { if (sabe(p[c])) l = l.concat(frases(p[c])); });
    respondidas(respostas).forEach(function (r) {
      var s = simples(r.resposta);
      if (CONFIRMA.test(s)) l.push(simples(r.pergunta) + ' ' + s);
      else if (!/^(?:nao|nenhum\w*|nunca|nada)[.!]?$/.test(s)) l = l.concat(frases(r.resposta));
    });
    return l;
  }
  function veioDoRelato(texto, lista, parte) {
    var a = raizes(texto);
    if (!a.length) return false;
    return lista.some(function (f) {
      var b = raizes(f), n = a.filter(function (x) { return b.indexOf(x) >= 0; }).length;
      return n >= Math.min(2, a.length) && n / a.length >= parte && (falta(texto) ? falta(f) : !negada(f));
    });
  }

  var AVISO = 'Sem dados para avaliar: ';
  function sustentar(rel, processo, respostas) {
    if (!rel) return rel;
    var antes = Array.isArray(rel.dimensoes) ? rel.dimensoes : null, faltam = [], notas = [];
    if (antes) rel.dimensoes = DIMENSOES.map(function (d) {
      var x = antes.filter(function (y) { return y && simples(y.nome) === simples(d.nome); })[0], n = x && !x.sem_dados ? Math.round(Number(x.nota)) : 0;
      if (n >= 1 && n <= 5 && temDados(d, processo, respostas)) { notas.push(n); return { nome: d.nome, nota: n, comentario: x.comentario }; }
      faltam.push(d.nome);
      return { nome: d.nome, nota: null, sem_dados: true, comentario: 'Falta saber: ' + d.perguntar };
    });
    rel.avaliadas = notas.length;
    rel.nota_geral = notas.length >= MINIMO ? Math.round(notas.reduce(function (a, b) { return a + b; }, 0) / notas.length) : null;
    var lista = contadas(processo, respostas);
    rel.causas = (rel.causas || []).map(function (c) {
      var certa = veioDoRelato(c.causa_raiz, lista, 0.6) && veioDoRelato(c.problema, lista, 0.5);
      var o = { problema: c.problema, causa_raiz: c.causa_raiz };
      if (!certa) { o.a_confirmar = true; o.perguntar = /\?\s*$/.test(c.perguntar || '') ? c.perguntar : PERGUNTA_CAUSA; }
      return o;
    });
    if (faltam.length) rel.conferir = [AVISO + faltam.join(', ') + '. Essas partes ficaram sem nota e fora da nota geral.']
      .concat((rel.conferir || rel.contradicoes || []).filter(function (x) { return String(x).indexOf(AVISO) !== 0; }));
    return rel;
  }
  return { sustentar: sustentar, temDados: temDados, sabe: sabe, DIMENSOES: DIMENSOES, SEM_DADOS: SEM_DADOS, POSSIVEL: POSSIVEL, PERGUNTA_CAUSA: PERGUNTA_CAUSA };
});
