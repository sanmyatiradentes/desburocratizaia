/* DesburocratizaIA — nota e causa só com base no que a pessoa contou.
 * Usado pelo servidor (api/_lib/conferir.js) e pela página, que também passa por aqui o diagnóstico já guardado no aparelho.
 *  - dimensão sem nada que a sustente fica sem nota: "sem dados para avaliar", fora da média, da tela e do PDF;
 *  - dizer que o dado NÃO foi informado, em qualquer redação, não é dado: nem na resposta, nem no comentário da IA;
 *  - desperdício sem base no relato sai "a confirmar", e meta com número que ninguém informou fica a definir;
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

  // ---------- frase que diz que o dado não foi informado ----------
  var DITO = '(?:informad|mencionad|relatad|especificad|detalhad|descrit|declarad|contad|esclarecid|fornecid|levantad|conhecid|medid|mensurad|cronometrad|citad|identificad|indicad|apontad|dit[oa])\\w*';
  var DADO = '(?:informac\\w*|dados?|certeza|ideia|nocao|mencao|medic\\w*|estimativa|como (?:saber|dizer|avaliar)|registros? d[eoa]s? (?:tempo|prazo|volume|filas?|quantidade|espera))\\b';
  var AUSENTE = new RegExp('\\b(?:' + [
    'nao (?:(?:foi|foram|e|sao|esta|estao|ficou|ficaram|tenha|tenham|havia|chegou a|sido|ser|bem|ainda) ){0,3}' + DITO,
    'nao (?:sei|soube|soubemos|sabemos|sabia|se sabe|lembro|lembramos|consta\\w*|informei|informou|informaram|informamos|contei|contou|contaram|contamos|disse|disseram|falei|falou|mencionei|mencionou|relatei|relatou|especificou|detalhou|medi|medimos|(?:da|deu) para (?:saber|dizer|avaliar|afirmar)|(?:consigo|conseguimos|sei|e possivel) (?:dizer|informar|precisar|avaliar|estimar|afirmar))\\b',
    'nao (?:ha|houve|havia|se tem|tenho|temos|tem|existe\\w*|possu\\w+|recebi|recebemos) (?:\\w+ ){0,2}' + DADO,
    '(?:relato|texto|descricao|servidor|pessoa|voce|resposta) nao (?:informa|conta|diz|menciona|fala|cita|traz|especifica|detalha|esclarece|explica)\\b',
    'nao (?:ficou|esta|e) claro (?:se|quant\\w+|qua\\w+|como|onde)\\b', 'nao (?:foi|e|era) possivel (?:saber|dizer|identificar|avaliar|estimar|medir|afirmar|determinar)\\b',
    'ninguem (?:sabe|soube|mede|mediu|informou|disse|contou)\\b',
    '(?:sem|falta\\w*|ausencia|carece\\w*|nenhum\\w*|nada) (?:\\w+ ){0,4}(?:' + DITO + '|' + DADO + ')',
    'nada (?:sobre|a respeito)\\b',
    'falt(?:a|ou|am|aram) (?:saber|informar|confirmar|levantar|medir|contar|dizer|esclarecer)\\b',
    '(?:informac\\w*|dados?) (?:\\w+ ){0,5}(?:ausentes?|insuficientes?|indisponive\\w*|inexistentes?)\\b',
    'desconhecid[oa]s?\\b', 'ignorad[oa]s?\\b', 'a (?:confirmar|definir|levantar|esclarecer|informar)\\b', 'em branco\\b', 'n\\/[aid]\\b', 'deix\\w+ de informar\\b', 'tambem nao$'
  ].join('|') + ')');
  // aqui a falta de informação é um problema do próprio processo: "o cidadão não é informado", "falta dado no pedido"
  var AVISO_A_QUEM = /(^|\b\w+ )(?:cidada\w*|usuari\w*|client\w*|requerente\w*|solicitante\w*|interessad\w*|alun\w*|pacient\w*|contribuint\w*|famili\w*|morador\w*|populacao) (?:fica\w* |continua\w* |sai\w* )?(?:sem informac|nao (?:e|sao|foi|foram|tem|recebe\w*) (?:informa|avisa))/;
  var FALTA_NO_PEDIDO = /\b(?:dados?|informac\w*) n[oa]s? (?:pedido|requerimento|formulario|ficha|documento|solicitac)|\b(?:volta\w*|devolv\w*|cheg\w*|vem|incomplet\w*)\b[^,]{0,40}\b(?:sem|falta\w*)(?: de)? (?:\w+ )?(?:dados?|informac)/;
  function ausente(p) {
    var q = AVISO_A_QUEM.exec(p);
    return AUSENTE.test(p) && !FALTA_NO_PEDIDO.test(p) && !(q && !/^(?:d[eoa]s?|pel[oa]s?|sobre) $/.test(q[1]));
  }
  var CONTRASTE = /\s*\b(?:mas|porem|so que|contudo|entretanto|no entanto|todavia|embora|apesar de|ainda que)\b\s*/;
  var DURACAO = /(?:\d|\b(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta))\s*(?:minuto|hora|dia|semana|mes|ano)/;
  var VERBO = /(?:^|(\w+) )(?:(?:ped|receb|confer|imprim|preench|devolv|emit|atend|abr|decid|exig)e|(?:solicit|cheg|mand|envi|encaminh|assin|analis|verific|digit|registr|cadastr|protocol|despach|aprov|autoriz|volt|entreg|busc|retir|arquiv|carimb|public|junt|anex|avali|pag|agend|separ|calcul|elabor|pass|valid|us|lev|fic|reclam|lig|avis|acumul|trav|atras|demor|esper|precis)a|faz|vai|tem|ha|existe|\w{2,}(?:amos|emos|imos|aram|eram|iram))m?\b/g;
  function temVerbo(p) {
    var m, achou = false; VERBO.lastIndex = 0;
    if (/^(?:se|onde|quando|quant\w+|quem|qua(?:l|is)|como|que|nem|por que)\b/.test(p)) return false;
    while ((m = VERBO.exec(p))) {
      if (!/^(?:d[eoa]s?|n[oa]s?|a|as|uma|para|por|sem|com|cada|sobre|tempo|e)$/.test(m[1] || '') && !(!m[1] && /^(?:demora|espera|entrega|volta|busca)$/.test(m[0]))) achou = true;
      VERBO.lastIndex = m.index + (m[1] ? m[1].length + 1 : m[0].length || 1);
    }
    return achou;
  }
  // separa o que foi contado do que a frase só diz que falta: {tem: texto que vale, falta: trechos sem dado}
  function separar(v) {
    var tem = [], falta = [], antes = null;
    String(v == null ? '' : v).split(/\n+/).forEach(function (linha) {
      (simples(linha).match(/[^.!?;]+(?:\.(?=\d)[^.!?;]+)*[.!?;]*/g) || []).forEach(function (f) {
        var fim = f.replace(/[^?]/g, ''), s = f.replace(/[.!?;\s]+$/, '').trim();
        if (!s) return;
        if (!ausente(s)) { tem.push(s); antes = fim ? tem.length : null; return; }
        var blocos = s.split(CONTRASTE), sobrou = 0;
        blocos.forEach(function (b, i) {
          b = b.replace(/^[\s,]+|[\s,]+$/g, ''); if (!b) return;
          // "o tempo, porém, não foi informado": o começo é o assunto do que falta
          var seguinte = (blocos[i + 1] || '').replace(/^[\s,]+/, '');
          if (!ausente(b) && !(/^(?:ainda |tambem )?(?:nao|nada)\b/.test(seguinte) && ausente(seguinte))) { tem.push(b); sobrou++; return; }
          b.split(/\s*[,()]\s*|\s+-\s+|\s+e\s+/).forEach(function (p) {
            p = p.trim(); if (!p) return;
            if (!ausente(p) && (temVerbo(p) || DURACAO.test(p))) { tem.push(p); sobrou++; } else falta.push(p);
          });
        });
        if (antes && !sobrou) falta.push(tem.splice(antes - 1, 1)[0]); // "Tempo de espera? Não informado."
        antes = null;
      });
    });
    return {tem: tem.join('. '), falta: falta.join('. ')};
  }
  function util(v) { return separar(v).tem; }
  function sabe(v) { var x = separar(v); return !!x.tem && (!!x.falta || !NAO_SABE.test(simples(v))); }
  var NEGA = /^(nao|nenhum|nenhuma|nunca|nada)\b/, CONFIRMA = /^(sim|isso|exato|exatamente|correto|certo|com certeza)\b/;

  var ACAO = /\b(?:ped|solicit|requer|receb|cheg|mand|envi|encaminh|remet|assin|confer|analis|verific|digit|registr|cadastr|protocol|imprim|preench|despach|aprov|autoriz|devolv|volt|entreg|busc|retir|emit|arquiv|carimb|public|junt|anex|avali|decid|pag|agend|atend|separ|calcul|elabor|faz|vai|passa|abr|valid|distribu|libera|consult|liga|avis|lanc|empenh|liquid|cota)\w*/g;
  var QUEM = /\b(?:cidada\w*|usuari\w*|client\w*|requerente\w*|solicitante\w*|interessad\w*|servidor\w*|alun\w*|pacient\w*|contribuint\w*|famili\w*|morador\w*|empresas?|fornecedor\w*|populac\w*|pessoas?|quem (?:pede|solicita|precisa|e atendido))\b/;
  var VIVE = /\b(?:reclam\w*|queix\w*|esper\w*|demor\w*|precisa\w*|volta\w*|busca\w*|retira\w*|liga\w*|avis\w*|acompanh\w*|presencial\w*|balcao|atendid\w*|nao (?:sabe|entende|consegue|e informad\w*|recebe\w*)|sem informac\w*|perde\w*|desist\w*)\b/;
  function frases(t) { return simples(t).split(/[.!?;\n]+/).map(function (f) { return f.trim(); }).filter(Boolean); }

  // sustenta: o que foi contado fala disso. pergunta: a pergunta da IA era sobre isso, e a pessoa respondeu.
  var DIMENSOES = [
    { nome: 'Fluxo e etapas', assunto: /\b(?:etapas?|fluxo|passos?|sequencia)\b/, perguntar: 'Quais são as etapas, na ordem, e quem faz cada uma?',
      sustenta: function (t) { var a = t.match(ACAO) || []; return a.length > 1 || a.length === 1 && t.split(/[,;.]| e | depois | entao /).filter(function (x) { return x.trim(); }).length > 1; },
      pergunta: /\b(?:etapas?|passo a passo|passos|quem faz|o que acontece|logo depois|em seguida)\b/ },
    { nome: 'Exigências e documentos', assunto: /\b(?:exig\w*|document\w*|assinatur\w*|normas?|conferenc\w*)\b/, perguntar: 'Que documentos, assinaturas e conferências são exigidos?',
      sustenta: function (t) { return /\b(?:documento\w*|documentac\w*|assin\w*|copias?|carimb\w*|formulari\w*|requeriment\w*|comprovante\w*|certido\w*|certidao|autentica\w*|conferenci\w*|confere\w*|conferir|exig\w*|portarias?|instruc(?:ao|oes) normativas?|normas?|parecer\w*|laudos?|oficios?|anexos?|declarac\w*|firma|papelada)\b/.test(t); },
      pergunta: /\b(?:quais|que|quantos|quantas|algum\w*|precisa\w*|exig\w*|pede\w*|existe\w*|ha|quem)\b[^?]{0,40}\b(?:document\w*|assin\w*|copias?|exig\w*|conferenc\w*|confere\w*|formular\w*|normas?|portarias?)/ },
    { nome: 'Tempo e filas', assunto: /\b(?:tempos?|prazos?|esper\w*|filas?|demor\w*|volume|quantidade)\b/, firme: DURACAO, perguntar: 'Quanto tempo leva do pedido à entrega e onde o pedido fica parado?',
      sustenta: function (t) { return /\b(?:minutos?|horas?|dias?|semanas?|mes(?:es)?|anos?)\b/.test(t.replace(/\b(?:por|ao|cada|todo) (?:dia|mes|semana|ano)\b/g, '').replace(/\b\w+ vez(?:es)? (?:por|ao|na) \w+/g, '')) || /\b(?:filas?|espera\w*|aguard\w*|parad[oa]s?|acumul\w*|represad\w*|demor\w*|atras\w*|empilh\w*|trav\w*|gargalos?|lent[oa]s?|rapid[oa]s?|na hora|imediat\w*)\b/.test(t); },
      pergunta: /\b(?:quanto tempo|quantos dias|prazos?|demor\w*|filas?|parad[oa]s?|acumul\w*|esper\w*|atras\w*)\b/ },
    { nome: 'Uso de tecnologia', assunto: /\b(?:sistemas?|planilhas?|tecnologi\w*|digita\w*|ferramentas?|aplicativos?|informatiz\w*)\b/, perguntar: 'O que é feito em papel, em planilha, por e-mail ou em sistema?',
      sustenta: function (t) { return /\b(?:sistemas?|softwares?|aplicativos?|plataformas?|portal|site|digital|digitaliz\w*|digita\w*|on-?line|internet|eletronic\w*|planilhas?|excel|e-?mails?|whats ?app|zap|papel|papeis|papelada|impress\w*|imprim\w*|manual|manualmente|a mao|caderno|livro|computador\w*|siged|siafi|siape|sigepe|saj|1doc|e-protocolo)\b/.test(t) || /\b(?:no|pelo|do|ao|usa(?:mos)?|via|o|tem(?:os)?) sei\b/.test(t) || /^sei[.!]?$/.test(t); },
      pergunta: /\b(?:sistemas?|planilhas?|papel|e-?mails?|digita\w*|eletronic\w*|tecnologi\w*|aplicativos?|on-?line|redigita\w*)\b/ },
    { nome: 'Foco em quem é atendido', assunto: /\b(?:cidada\w*|usuari\w*|atendid\w*|satisf\w*|reclam\w*|experiencia|publico)\b/, perguntar: 'O que quem é atendido mais reclama e como fica sabendo do andamento?',
      sustenta: function (t) { return /\b(?:reclam\w*|queix\w*|satisf\w*|insatisf\w*|ouvidoria|elogi\w*)\b/.test(t) || frases(t).some(function (f) { return QUEM.test(f) && VIVE.test(f); }); },
      pergunta: /\b(?:reclam\w*|queix\w*|satisf\w*|insatisf\w*|elogi\w*|fica sabendo|acompanha\w*|avisad\w*)\b/ }
  ];

  // Nome do processo, órgão, estado e entrega não dizem como o processo funciona: não sustentam nota.
  var FALAM = ['entrada', 'participantes', 'etapas', 'tempo', 'volume', 'incomodo'];
  function respondidas(respostas) { return (respostas || []).filter(function (r) { return r && sabe(r.resposta); }); }
  function temDados(dim, processo, respostas) {
    var p = processo || {};
    if (dim === DIMENSOES[2] && sabe(p.tempo) && /\d|\b(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze|vinte|trinta)\b|\w{5,}/.test(util(p.tempo))) return true;
    var fala = FALAM.filter(function (c) { return sabe(p[c]) && !(dim === DIMENSOES[0] && c !== 'etapas'); });
    if (fala.some(function (c) { return dim.sustenta(util(p[c])); })) return true;
    return respondidas(respostas).some(function (r) {
      var x = separar(r.resposta), q = simples(r.pergunta);
      if (dim.sustenta(x.tem)) return true;
      if (x.falta || !dim.pergunta.test(q)) return false; // respondeu outra coisa e disse que isto faltou
      if (NEGA.test(x.tem) || CONFIRMA.test(x.tem)) return true;
      // pergunta sobre duas coisas: a resposta vale para aquela de que ela fala
      return !DIMENSOES.some(function (d) { return d !== dim && d.pergunta.test(q) && d.sustenta(x.tem); });
    });
  }
  // o próprio comentário admite que falta o dado desta parte: não há o que pontuar
  function admiteFalta(dim, comentario) {
    var x = separar(comentario);
    if (!x.falta) return false;
    return !x.tem || dim.assunto.test(x.falta) && !(dim.firme ? dim.firme.test(x.tem) : dim.sustenta(x.tem));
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
    ['participantes', 'etapas', 'tempo', 'volume', 'incomodo'].forEach(function (c) { if (sabe(p[c])) l = l.concat(frases(util(p[c]))); });
    respondidas(respostas).forEach(function (r) {
      var s = util(r.resposta);
      if (CONFIRMA.test(s)) l.push(simples(r.pergunta) + ' ' + s);
      else if (!/^(?:nao|nenhum\w*|nunca|nada)[.!]?$/.test(s)) l = l.concat(frases(s));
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

  // ---------- desperdícios e metas ----------
  var FALA_FILA = /\b(?:filas?|esperas?|aguard\w*|demor\w*|parad[oa]s?|acumul\w*|represad\w*|atras\w*|gargalos?|estoque)\b/;
  var FALA_TALENTO = /\b(?:talentos?|ocios\w*|subutiliz\w*|capacidade|potencial)\b/;
  var CONTOU_TALENTO = /\b(?:talentos?|ocios\w*|subutiliz\w*|repetitiv\w*|mecanic\w*|qualificad\w*|capacitad\w*|formad[oa]s?|ideias?|sugest\w*|ninguem ouve)\b/;
  function semBase(texto, lista, tempo) {
    var s = simples(texto);
    return FALA_FILA.test(s) && !tempo || FALA_TALENTO.test(s) && !lista.some(function (f) { return CONTOU_TALENTO.test(f); });
  }
  var NUMERO = /\d+(?:[.,]\d+)?/g, META_A_DEFINIR = 'a definir pelo gestor, depois de medir como está hoje';
  // número na meta só fica se a pessoa o contou ou se há um tempo de hoje para comparar
  function metaSemBase(x, contado, tempo) {
    var t = simples(x.meta), tem = contado.match(NUMERO) || [];
    var n = (t.match(NUMERO) || []).filter(function (k) { return tem.indexOf(k) < 0; });
    if (!n.length && !/\b(?:dez|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem) por cento\b/.test(t)) return false;
    return !(tempo && /\b(?:tempo|prazo|dias?|horas?|demora|espera)\b/.test(simples(x.nome) + ' ' + t));
  }

  var AVISO = 'Sem dados para avaliar: ';
  function sustentar(rel, processo, respostas) {
    if (!rel) return rel;
    var antes = Array.isArray(rel.dimensoes) ? rel.dimensoes : null, faltam = [], notas = [];
    if (antes) rel.dimensoes = DIMENSOES.map(function (d) {
      var x = antes.filter(function (y) { return y && simples(y.nome) === simples(d.nome); })[0], n = x && !x.sem_dados ? Math.round(Number(x.nota)) : 0;
      if (n >= 1 && n <= 5 && temDados(d, processo, respostas) && !admiteFalta(d, x.comentario)) { notas.push(n); return { nome: d.nome, nota: n, comentario: x.comentario }; }
      faltam.push(d.nome);
      return { nome: d.nome, nota: null, sem_dados: true, comentario: 'Falta saber: ' + d.perguntar };
    });
    rel.avaliadas = notas.length;
    rel.nota_geral = notas.length >= MINIMO ? Math.round(notas.reduce(function (a, b) { return a + b; }, 0) / notas.length) : null;
    var lista = contadas(processo, respostas), tempo = temDados(DIMENSOES[2], processo, respostas), contado = lista.join(' ; ');
    var duracao = DURACAO.test(contado) || sabe((processo || {}).tempo) && /\d/.test(util(processo.tempo));
    if (Array.isArray(rel.desperdicios)) rel.desperdicios.forEach(function (x) {
      if (!veioDoRelato(x.onde, lista, 0.5) || semBase([x.tipo, x.onde, x.efeito].join(' '), lista, tempo)) x.a_confirmar = true; else delete x.a_confirmar;
    });
    if (Array.isArray(rel.indicadores)) rel.indicadores.forEach(function (x) {
      if (!x.a_definir && metaSemBase(x, contado, duracao)) { x.a_definir = true; x.meta = META_A_DEFINIR; }
    });
    rel.causas = (rel.causas || []).map(function (c) {
      var certa = veioDoRelato(c.causa_raiz, lista, 0.6) && veioDoRelato(c.problema, lista, 0.5) && !semBase(c.problema + ' ' + c.causa_raiz, lista, tempo);
      var o = { problema: c.problema, causa_raiz: c.causa_raiz };
      if (!certa) { o.a_confirmar = true; o.perguntar = /\?\s*$/.test(c.perguntar || '') ? c.perguntar : PERGUNTA_CAUSA; }
      return o;
    });
    if (faltam.length) rel.conferir = [AVISO + faltam.join(', ') + '. Essas partes ficaram sem nota e fora da nota geral.']
      .concat((rel.conferir || rel.contradicoes || []).filter(function (x) { return String(x).indexOf(AVISO) !== 0; }));
    return rel;
  }
  return { sustentar: sustentar, separar: separar, util: util, temDados: temDados, sabe: sabe, DIMENSOES: DIMENSOES, SEM_DADOS: SEM_DADOS, POSSIVEL: POSSIVEL, PERGUNTA_CAUSA: PERGUNTA_CAUSA };
});
