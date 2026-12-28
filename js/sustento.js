/* DesburocratizaIA — nota e causa só com base no que a pessoa contou.
 * Usado pelo servidor (api/_lib/conferir.js) e pela página, que também passa por aqui o diagnóstico já guardado no aparelho.
 *  - dimensão sem nada que a sustente fica sem nota: "sem dados para avaliar", fora da média, da tela e do PDF;
 *  - dizer que o dado NÃO foi informado, em qualquer redação, não é dado: nem na resposta, nem no comentário da IA;
 *  - desperdício sem base no relato sai "a confirmar", e meta com número que ninguém informou fica a definir;
 *  - uma menção solta a documento ou a etapa não sustenta nota: veja PARTES_FLUXO e PARTES_EXIGENCIA;
 *  - aviso de "Confira antes de usar" só fica se o trecho de que ele fala ainda está no diagnóstico;
 *  - número, prazo ou ganho que ninguém informou sai do plano, do primeiro passo e do resumo: "a definir pelo gestor";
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

  // Base mínima de "Fluxo e etapas" e "Exigências e documentos", somando tudo o que a pessoa contou:
  //  - fluxo: três ações diferentes, ou duas ações com dois participantes diferentes ("o RH confere, a chefia assina");
  //  - exigências: dois tipos diferentes (documento e assinatura, por exemplo), ou um tipo com a quantidade ("três cópias").
  // Quem respondeu a uma pergunta da entrevista sobre o assunto também dá base, como nas outras partes.
  var PARTES_FLUXO = /\b(?:pede\w*|pedir|solicit|requer(?!iment)|receb|cheg|mand|envi|encaminh|remet|assin|confer|analis|verific|digit|registr|cadastr|protocola|imprim|preench|despach|aprov|autoriz|devolv|volta|entreg|busc|retir|emit|arquiva|carimb|publica|junta|anexa|avali|decid|paga|agend|atend|separ|calcul|elabor|valid|distribu|libera|consult|liga|avis|lanc|empenh|liquid)\w*/g;
  var QUEM_FAZ = /\b(?:rh|recursos humanos|chef\w*|diret\w*|geren\w*|coorden\w*|secretari\w*|protocolo|arquivo|juridico|financeiro|setor|servidor\w*|cidada\w*|usuari\w*|requerente\w*|solicitante\w*|alun\w*|pacient\w*|empresas?|fornecedor\w*|gestor\w*|atendente\w*|recepc\w*|ti|equipe|fiscal|almoxarifado|patrimonio)\b/g;
  var PARTES_EXIGENCIA = [/\b(?:documento|documentac|papelada|anexos?\b|declarac|laudo|parecer|oficio)\w*/, /\b(?:assin|firma\b)\w*/, /\bcopias?\b/, /\b(?:carimb|autentica)\w*/, /\b(?:formulari|requeriment)\w*/, /\b(?:comprovante|certid)\w*/, /\b(?:conferenci|confere|conferir|conferid)\w*/, /\b(?:portarias?|instruc(?:ao|oes) normativas?|normas?)\b/];
  var COM_QUANTIDADE = /\b(?:\d+|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) (?:\w+ )?(?:documento|assinatura|copia|via|carimbo|formulario|comprovante|certid|conferencia|declarac|anexo)/;
  function diferentes(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }).length; }
  function bastaFluxo(t) {
    var acoes = diferentes((t.match(PARTES_FLUXO) || []).map(function (x) { return x.slice(0, 4); }));
    return acoes > 2 || acoes === 2 && diferentes((t.match(QUEM_FAZ) || []).map(function (x) { return x.slice(0, 5); })) > 1;
  }
  function bastaExigencia(t) { return PARTES_EXIGENCIA.filter(function (x) { return x.test(t); }).length > 1 || COM_QUANTIDADE.test(t); }

  // sustenta: o que foi contado fala disso. basta: a base mínima, quando uma menção é pouco. pergunta: a pergunta da IA era sobre isso, e a pessoa respondeu.
  var DIMENSOES = [
    { nome: 'Fluxo e etapas', assunto: /\b(?:etapas?|fluxo|passos?|sequencia)\b/, basta: bastaFluxo, perguntar: 'Quais são as etapas, na ordem, e quem faz cada uma?',
      sustenta: function (t) { var a = t.match(ACAO) || []; return a.length > 1 || a.length === 1 && t.split(/[,;.]| e | depois | entao /).filter(function (x) { return x.trim(); }).length > 1; },
      pergunta: /\b(?:etapas?|passo a passo|passos|quem faz|o que acontece|logo depois|em seguida)\b/ },
    { nome: 'Exigências e documentos', assunto: /\b(?:exig\w*|document\w*|assinatur\w*|normas?|conferenc\w*)\b/, basta: bastaExigencia, perguntar: 'Que documentos, assinaturas e conferências são exigidos?',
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
    var lidas = respondidas(respostas);
    if (dim.basta) {
      if (dim.basta(fala.map(function (c) { return util(p[c]); }).concat(lidas.map(function (r) { return util(r.resposta); })).join('. '))) return true;
    } else if (fala.some(function (c) { return dim.sustenta(util(p[c])); })) return true;
    return lidas.some(function (r) {
      var x = separar(r.resposta), q = simples(r.pergunta);
      if (dim.sustenta(x.tem) && (!dim.basta || dim.pergunta.test(q))) return true;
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
    if (LEGAL.test(t) && !/%|por cento/.test(t)) return false; // prazo que é da lei
    var n = (t.match(NUMERO) || []).filter(function (k) { return tem.indexOf(k) < 0; });
    if (!n.length && !/\b(?:dez|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem) por cento\b/.test(t)) return false;
    return !(tempo && /\b(?:tempo|prazo|dias?|horas?|demora|espera)\b/.test(simples(x.nome) + ' ' + t));
  }

  // meta a definir: o "como medir" e o nome não podem trazer o número que a meta deixou de ter
  var COMO_PADRAO = 'Medir como está hoje e comparar depois da mudança';
  var ALVO = /\b(?:metas?|ating\w*|alcanc\w*|cheg\w* a|superior\w*|acima de|abaixo de|pelo menos|no minimo|no maximo|mais de|menos de|ate)\b|[<>≥≤]/;
  function semNumeroNovo(x, contado) {
    var tem = contado.match(NUMERO) || [];
    x.como_medir = (String(x.como_medir || '').match(/[^.!?;]+(?:[.](?=\d)[^.!?;]+)*[.!?;]*\s*/g) || []).filter(function (f) {
      var s = simples(f), n = (s.match(NUMERO) || []).filter(function (k) { return tem.indexOf(k) < 0; });
      return !(n.length && (/\d\s*%|por cento/.test(s) || ALVO.test(s)));
    }).join('').replace(/[;\s]+$/, '').trim() || COMO_PADRAO;
    x.nome = String(x.nome || '').replace(/\s*\(?(?:(?:acima|superior|maior|igual|pelo menos|no mínimo|mais|menos|até|em|de|do que|a|que|ou|>|<|≥|≤)\s*)*(\d+(?:[.,]\d+)?)\s*%\)?/gi, function (t, n) { return tem.indexOf(n) < 0 ? '' : t; }).trim() || 'Resultado';
  }

  // ---------- avisos órfãos ----------
  // número com unidade citado no aviso ("90%", "10 dias"): precisa estar no diagnóstico ou no que a pessoa contou
  var CITADO = /\d+(?:[.,]\d+)?\s*(?:%|(?:segundo|minuto|hora|dia|semana|mes|ano)\w*)/g;
  var EXTENSO = /\b(?:dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta|sessenta|noventa)\b[^.|]{0,12}\b(?:segundo|minuto|hora|dia|semana|mes|ano)/;
  var LISTA_CAMPOS = { dimensoes: ['comentario'], fluxo: ['etapa', 'comentario'], desperdicios: ['tipo', 'onde', 'efeito'], causas: ['problema', 'causa_raiz', 'perguntar'], recomendacoes: ['acao', 'como'], indicadores: ['nome', 'como_medir', 'meta'], cuidados: null };
  function corpo(rel) {
    var l = [rel.titulo, rel.resumo, rel.primeiro_passo];
    Object.keys(LISTA_CAMPOS).forEach(function (c) { (Array.isArray(rel[c]) ? rel[c] : []).forEach(function (x) {
      if (x && !x.sem_dados) l = l.concat(LISTA_CAMPOS[c] ? LISTA_CAMPOS[c].map(function (k) { return x[k]; }) : x);
    }); });
    return simples(l.filter(function (x) { return typeof x === 'string'; }).join(' | '));
  }
  var FALA_ESPERA = /\b(?:filas?|esperas?|esperam|aguard\w+|parad[oa]s?|represad\w*|acumul\w+|ocios\w+)\b/;
  function semOrfaos(rel, processo, respostas) {
    if (!Array.isArray(rel.conferir)) return rel;
    var texto = corpo(rel), p = processo || {};
    var tudo = texto + ' | ' + simples(Object.keys(p).map(function (k) { return p[k]; }).concat((respostas || []).map(function (r) { return r ? r.pergunta + ' ' + r.resposta : ''; })).join(' | '));
    var temMeta = !Array.isArray(rel.indicadores) || rel.indicadores.some(function (x) { return !x.a_definir; });
    rel.conferir = rel.conferir.map(function (a) {
      var s = simples(a), m;
      if (/^as metas sao sugestao/.test(s)) return temMeta ? a : null;
      if (/^o diagnostico fala em fila/.test(s)) return FALA_ESPERA.test(texto) ? a : null;
      if ((m = /^(O (?:tempo de hoje|número) citado|O diagnóstico cita sistema ou ferramenta) \(([^)]*)\)/.exec(a))) {
        var ficam = m[2].split(', ').filter(function (t) { return texto.indexOf(simples(t)) >= 0; });
        return ficam.length ? a.replace('(' + m[2] + ')', function () { return '(' + ficam.join(', ') + ')'; }) : null;
      }
      return (s.match(CITADO) || []).every(function (n) {
        return tudo.replace(/\s+%/g, '%').indexOf(n.replace(/\s+%/, '%')) >= 0 || !/%/.test(n) && EXTENSO.test(tudo); // "vinte e cinco dias": na dúvida, o aviso fica
      }) ? a : null;
    }).filter(Boolean);
    return rel;
  }

  // ---------- número, prazo e ganho que a pessoa não informou ----------
  // Os mesmos leitores servem ao diagnóstico, ao chat (api/_lib) e à página. Sem "(?<!": celular antigo não abre o arquivo inteiro se houver.
  var MARCA = 'suposição da IA, confirme', SELO = 'sugestão da IA, valide', GESTOR = 'a definir pelo gestor';
  var POR_EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
    quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90 };
  var N = '\\d+(?:[.,]\\d+)?|' + Object.keys(POR_EXTENSO).join('|');
  function valor(n) { return POR_EXTENSO[n] || Number(n.replace(/\.(?=\d{3})/g, '').replace(',', '.')); }
  var DEZENAS = new RegExp('\\b(vinte|trinta|quarenta|cinquenta|sessenta|noventa) e (um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)\\b', 'g');
  // mesmo tamanho do original ("vinte e cinco" vira "25" e espaços): a posição achada aqui serve para copiar o trecho com acento
  function baixo(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(DEZENAS, function (tudo, d, u) { return String(POR_EXTENSO[d] + POR_EXTENSO[u]).padEnd(tudo.length); }); }
  var HORAS = { segundo: 1 / 3600, minuto: 1 / 60, hora: 1, dia: 24, semana: 168, mes: 720, ano: 8640 };
  var PRAZO = '(^|[^\\w,.])(' + N + ')(?:\\s*(?:a|ou|e|ate|-|–)\\s*(' + N + '))?\\s*(segundo|minuto|hora|dia|semana|mes|ano)(?:s|es)?\\b';
  var QUANTIA = '(^|[^\\w,.])(\\d+(?:[.,]\\d+)?)\\s*(%|pedidos?|processos?|solicitac(?:ao|oes)|requerimentos?|documentos?|certid(?:ao|oes)|servidores?|pessoas?|atendimentos?)';
  function todos(re, t, f) { var r = new RegExp(re, 'g'), m; while ((m = r.exec(t))) f(m, m.index + m[1].length, m[0].length - m[1].length); }
  // "um segundo servidor confere": aí "segundo" é ordem, não tempo. {h: horas, i: posição, n: tamanho}
  function prazos(t) {
    var l = [];
    todos(PRAZO, t, function (m, i, n) {
      if (m[4] === 'segundo' && /^(?:um|uma)$/.test(m[2])) return;
      [m[2], m[3]].filter(Boolean).forEach(function (x) { l.push({ h: Math.round(valor(x) * HORAS[m[4]] * 3600) / 3600, i: i, n: n }); });
    });
    return l;
  }
  function quantias(t) { var l = []; todos(QUANTIA, t, function (m, i, n) { l.push({ v: valor(m[2]), de: m[3], i: i, n: n }); }); return l; }
  // O que a pessoa contou. A pergunta da IA só vale como dito se a resposta não a nega; os números dela, só se a resposta confirma.
  function oQueContou(processo, respostas) {
    function vale(v) { var x = separar(v); return x.falta ? x.tem : String(v); } // "tempo de espera não foi informado" não é contar que há espera
    function limpo(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    var p = processo || {}, texto = Object.keys(p).map(function (k) { return p[k]; }).filter(function (v) { return typeof v === 'string'; }).map(vale).join('\n'), comNumero = texto;
    (respostas || []).forEach(function (r) {
      var resp = vale(r && r.resposta || '').trim(), s = limpo(resp).toLowerCase(), q = (r && r.pergunta || '') + ' ';
      if (!resp || /^nao sei\b/.test(s)) return;
      texto += '\n' + (/^(nao|nenhum|nunca|nada)\b/.test(s) ? '' : q) + resp;
      comNumero += '\n' + (/^(sim|isso|exato|correto|certo)\b/.test(s) ? q : '') + resp;
    });
    var n = baixo(comNumero), numeros = [];
    todos('(^|[^\\w])(' + N + ')(?!\\w)', n, function (m) { numeros.push(valor(m[2])); });
    return { t: limpo(texto).toLowerCase(), n: n, prazos: new Set(prazos(n).map(function (x) { return x.h; })), numeros: new Set(numeros) };
  }
  var LEGAL = /\b(?:lei|decreto|lc|lindb|lai|lgpd|constituicao|cf|artigo|prazo legal|sumula|acordao)\b|\bart\.?\s*\d|planalto/;
  var TAREFA = /\b(?:reserv\w*|separ\w*|dediqu\w*|tire|gast\w*|reuna|reuniao|conversa\w*|hoje|passo)\b/;
  var CURTO = /(?:\d+|um|uma|dois|duas|tres|cinco|dez|quinze|vinte|trinta)\s*(?:minutos?|min|hora|horas)\b/;
  var NOSSO = /\b(?:trilhas?|21 dias|5 porques|cinco porques|5s|8 desperdicios)\b/;
  // prazo da lei, conteúdo do site e tarefa curta ("reserve 30 minutos") não são número inventado sobre o processo
  function numeroDeFora(s) {
    var corpo = s.replace(/^\W*(?:art\.?|artigo)\s*\d+\S*/, ''); // "Art. 3º" no começo é da minuta, não de uma lei
    return LEGAL.test(corpo) || NOSSO.test(s) || TAREFA.test(s) && CURTO.test(s) && !/\bmetas?\b/.test(s);
  }
  // trechos da frase com prazo, porcentagem, valor ou quantidade que a pessoa não informou
  function numerosNovos(frase, dito) {
    var s = baixo(frase), l = [], fora = LEGAL.test(s.replace(/^\W*(?:art\.?|artigo)\s*\d+\S*/, '')), v = {};
    var curta = TAREFA.test(s) && !/\bmetas?\b/.test(s), nosso = NOSSO.test(s);
    prazos(s).forEach(function (p) {
      var antes = s.slice(0, p.i), t = s.slice(p.i, p.i + p.n);
      if (fora || dito.prazos.has(p.h) || /\b(?:as|das|dia) $/.test(antes) && /\d\s*horas?$/.test(t)) return;   // "às 14 horas" é horário
      if (curta && /(?:minutos?|horas?)$/.test(t) && !/\bem ate $/.test(antes) || nosso && /^21\b/.test(t)) return; // "reserve 30 minutos", "trilha de 21 dias"
      if (/^uma?\b/.test(t) && !/\b(?:em|ate|dentro de|durante|por|prazo de|maximo de|menos de) $/.test(antes)) return; // "escolha um dia"
      if (/^(?:24 horas por dia|7 dias (?:por|da) semana)/.test(s.slice(p.i))) return;
      if (!v[p.i]) l.push(v[p.i] = { tipo: 'prazo', i: p.i, n: p.n + (/^ (?:uteis|corridos)\b/.exec(s.slice(p.i + p.n)) || [''])[0].length });
    });
    if (!fora) todos('(^|[^\\w,.])(\\d+)\\s*\\([a-z ]+\\)\\s*(?:minutos?|horas?|dias?|semanas?|meses|mes|anos?)\\b(?: uteis| corridos)?', s, function (m, i, n) { // "30 (trinta) dias"
      if (!prazos(m[0].replace(/\s*\([a-z ]+\)/, '')).every(function (p) { return dito.prazos.has(p.h); })) l.push({ tipo: 'prazo', i: i, n: n });
    });
    todos('(^|[^\\w,.])((?:' + N + ') vezes) (?:mais|menos|menor|maior)\\b', s, function (m, i) { if (dito.n.indexOf(m[2]) < 0) l.push({ tipo: 'ganho', i: i, n: m[2].length }); });
    var ditas = {}; quantias(dito.n.replace(/ por cento/g, '%')).forEach(function (q) { if (q.de === '%') ditas[q.v] = 1; });
    todos('(^|[^\\w,.])(' + N + '|cem)(?:\\s*%|\\s+por cento)', s, function (m, i, n) {
      var x = m[2] === 'cem' ? 100 : valor(m[2]);
      if (!ditas[x] && !(x === 100 && /^\s*(?:digita|eletronic|on-?line|gratuit|virtua)/.test(s.slice(i + n)))) l.push({ tipo: 'percentual', i: i, n: n });
    });
    if (!/\bmetade\b/.test(dito.t)) todos('(^|[^\\w])(pela metade)\\b', s, function (m, i, n) { l.push({ tipo: 'percentual', i: i, n: n, em: 'em ' }); });
    if (!fora) todos('(^|[^\\w])(r\\$\\s*\\d[\\d.,]*\\d|r\\$\\s*\\d)(?:\\s+(?:mil|milhao|milhoes))?', s, function (m, i, n) {
      if (dito.n.replace(/\s/g, '').indexOf(m[2].replace(/\s/g, '')) < 0) l.push({ tipo: 'valor', i: i, n: n });
    });
    if (!fora) quantias(s).forEach(function (q) { if (q.de !== '%' && !dito.numeros.has(q.v)) l.push({ tipo: 'quantidade', i: q.i, n: q.n }); });
    return l.sort(function (a, b) { return a.i - b.i; });
  }
  var FRASES = /[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g, FRASE_MARCADA = /sugest[ãa]o da IA|suposi[çc][ãa]o da IA/i;
  function juntar(l) { // "art. 5" e "n. 13" não terminam a frase
    return l.reduce(function (r, f) { if (r.length && /\b(?:art|arts|n|inc|sr|sra|dr|dra)\.\s*$/i.test(r[r.length - 1])) r[r.length - 1] += f; else r.push(f); return r; }, []);
  }
  function porMarca(f, m) { return f.replace(/\s*([.!?]*)(\s*)$/, function (_, p, e) { return ' (' + m + ')' + p + e; }); }
  // Proposta: o número sai e fica "a definir pelo gestor". Se há um tempo de hoje para comparar, o prazo proposto fica, com o selo de sugestão.
  function propor(texto, dito, duracao, semSelo) {
    return typeof texto !== 'string' ? texto : juntar(texto.normalize('NFC').match(FRASES) || [texto]).map(function (f) {
      var s = baixo(f), selo = false, tirou = false;
      numerosNovos(f, dito).reverse().forEach(function (x) {
        if (x.tipo === 'quantidade' || duracao && (x.tipo === 'prazo' || x.tipo === 'percentual' && /\b(?:tempo|prazo|demora|espera)\b/.test(s))) { selo = true; return; }
        f = f.slice(0, x.i) + (x.em || '') + '[' + x.tipo + ' ' + GESTOR + ']' + f.slice(x.i + x.n); tirou = true;
      });
      if (tirou && !/\b(?:SEI|SIGED|SAJ|SAPIENS|SIAFI|SIAPE|SIGEPE|1Doc|e-Protocolo)\b/.test(f)) f = f.replace(' (' + MARCA + ')', ''); // a marca era do número que saiu
      return selo && !semSelo && !FRASE_MARCADA.test(f) ? porMarca(f, SELO) : f;
    }).join('');
  }
  // Situação de hoje: o número fica, marcado como suposição da IA
  function descrever(texto, dito) {
    return typeof texto !== 'string' ? texto : juntar(texto.normalize('NFC').match(FRASES) || [texto]).map(function (f) {
      return !FRASE_MARCADA.test(f) && !/\bconfirm(?:e|ar)\b/i.test(f) && numerosNovos(f, dito).length ? porMarca(f, MARCA) : f;
    }).join('');
  }
  var GANHO = /\b(?:ganhos?|reduz\w*|reduc\w*|diminu\w*|metas?|objetivo|cair\w*|economi\w*|melhor\w*|aument\w*|ating\w*|alcanc\w*|pode\w*|permit\w*|sera\w*|proposta|esper(?:ado|ada|a-se)|mudancas?)\b/;
  function temBase(contado, processo) { return DURACAO.test(contado) || sabe((processo || {}).tempo) && /\d/.test(util(processo.tempo)); }
  // Plano, primeiro passo, cuidados, ganho do resumo e metas: vale na resposta nova e, na página, só na exibição do que está guardado.
  function semNumeroInventado(rel, processo, respostas) {
    if (!rel) return rel;
    var dito = oQueContou(processo, respostas), duracao = temBase(contadas(processo, respostas).join(' ; '), processo);
    function cada(lista, campos, f) { (Array.isArray(rel[lista]) ? rel[lista] : []).forEach(function (x) { if (x && !x.sem_dados) campos.forEach(function (k) { if (typeof x[k] === 'string') x[k] = f(x[k], dito, duracao); }); }); }
    if (typeof rel.resumo === 'string') rel.resumo = juntar(rel.resumo.match(FRASES) || [rel.resumo]).map(function (f) { return GANHO.test(baixo(f)) ? propor(f, dito, duracao) : descrever(f, dito); }).join('');
    cada('recomendacoes', ['acao', 'como'], propor);
    if (typeof rel.primeiro_passo === 'string') rel.primeiro_passo = propor(rel.primeiro_passo, dito, duracao);
    if (Array.isArray(rel.cuidados)) rel.cuidados = rel.cuidados.map(function (x) { return propor(x, dito, duracao); });
    (Array.isArray(rel.indicadores) ? rel.indicadores : []).forEach(function (x) {
      if (!x.a_definir && propor(x.meta, dito, duracao, true) !== x.meta) { x.a_definir = true; x.meta = META_A_DEFINIR; semNumeroNovo(x, contadas(processo, respostas).join(' ; ')); }
      x.como_medir = propor(x.como_medir, dito, duracao); x.nome = propor(x.nome, dito, duracao, true);
    });
    cada('dimensoes', ['comentario'], descrever); cada('fluxo', ['comentario'], descrever); cada('desperdicios', ['onde', 'efeito'], descrever); cada('causas', ['problema', 'causa_raiz'], descrever);
    return semOrfaos(rel, processo, respostas);
  }
  // cópia para mostrar: o que está guardado no aparelho não muda
  function exibir(rel, processo, respostas) { return rel ? semNumeroInventado(sustentar(JSON.parse(JSON.stringify(rel)), processo, respostas), processo, respostas) : rel; }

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
    var duracao = temBase(contado, processo);
    if (Array.isArray(rel.desperdicios)) rel.desperdicios.forEach(function (x) {
      if (!veioDoRelato(x.onde, lista, 0.5) || semBase([x.tipo, x.onde, x.efeito].join(' '), lista, tempo)) x.a_confirmar = true; else delete x.a_confirmar;
    });
    if (Array.isArray(rel.indicadores)) rel.indicadores.forEach(function (x) {
      if (!x.a_definir && (metaSemBase(x, contado, duracao) || /^\W*a definir\b/.test(simples(x.meta)))) { x.a_definir = true; x.meta = META_A_DEFINIR; }
      if (x.a_definir) semNumeroNovo(x, contado);
    });
    rel.causas = (rel.causas || []).map(function (c) {
      var certa = veioDoRelato(c.causa_raiz, lista, 0.6) && veioDoRelato(c.problema, lista, 0.5) && !semBase(c.problema + ' ' + c.causa_raiz, lista, tempo);
      var o = { problema: c.problema, causa_raiz: c.causa_raiz };
      if (!certa) { o.a_confirmar = true; o.perguntar = /\?\s*$/.test(c.perguntar || '') ? c.perguntar : PERGUNTA_CAUSA; }
      return o;
    });
    if (faltam.length) rel.conferir = [AVISO + faltam.join(', ') + '. Essas partes ficaram sem nota e fora da nota geral.']
      .concat((rel.conferir || rel.contradicoes || []).filter(function (x) { return String(x).indexOf(AVISO) !== 0; }));
    return semOrfaos(rel, processo, respostas);
  }
  return { exibir: exibir, semNumeroInventado: semNumeroInventado, numerosNovos: numerosNovos, oQueContou: oQueContou, prazos: prazos, quantias: quantias, valor: valor, baixo: baixo, numeroDeFora: numeroDeFora, MARCA: MARCA, SELO: SELO, LEGAL: LEGAL,
    sustentar: sustentar, semOrfaos: semOrfaos, metaSemBase: metaSemBase, META_A_DEFINIR: META_A_DEFINIR, DURACAO: DURACAO, MINIMO: MINIMO, separar: separar, util: util, temDados: temDados, sabe: sabe, DIMENSOES: DIMENSOES, SEM_DADOS: SEM_DADOS, POSSIVEL: POSSIVEL, PERGUNTA_CAUSA: PERGUNTA_CAUSA };
});
