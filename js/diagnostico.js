/* DesburocratizaIA — Diagnóstico do processo
 * 1) a pessoa conta o processo num formulário curto; 2) a IA faz perguntas, uma por vez (até 8);
 * 3) a IA devolve o diagnóstico, mostrado na página e baixado em PDF (montado no próprio aparelho).
 * Tudo fica só no aparelho (localStorage dbia_diag); o servidor não guarda nada. */
(function () {
  'use strict';
  var CHAVE = 'dbia_diag', API = '/api/diagnostico';
  var CAMPOS = ['nome', 'orgao', 'estado', 'entrada', 'saida', 'participantes', 'etapas', 'tempo', 'volume', 'incomodo'];
  var $ = function (id) { return document.getElementById(id); };
  var raiz = $('dg-app');
  if (!raiz) return;

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch (e) { return null; } }
  function gravar() { try { localStorage.setItem(CHAVE, JSON.stringify(est)); } catch (e) {} }
  var est = ler() || {fase: 'form', processo: {}, respostas: [], atual: null, relatorio: null};

  function consentido() {
    try { if (typeof consentiu !== 'undefined' && consentiu) return true; } catch (e) {}
    try { return localStorage.getItem('dbia_consent') === '1'; } catch (e) { return false; }
  }

  async function chamar(corpo) {
    var r = await fetch(API, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(corpo)});
    var j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.erro || 'Falha de conexão (' + r.status + ')');
    return j;
  }

  // ---------- telas ----------

  function passos(n) {
    var nomes = ['Conte o processo', 'Responda à IA', 'Receba o diagnóstico'];
    return '<ol class="dg-passos">' + nomes.map(function (t, i) {
      return '<li class="' + (i + 1 < n ? 'feito' : i + 1 === n ? 'ativo' : '') + '"><span>' + (i + 1) + '</span>' + t + '</li>';
    }).join('') + '</ol>';
  }

  function campo(id, rotulo, dica, tipo, obrig) {
    var v = esc(est.processo[id] || '');
    var entrada = tipo === 'area'
      ? '<textarea id="dg-' + id + '" rows="4" placeholder="' + esc(dica) + '">' + v + '</textarea>'
      : '<input id="dg-' + id + '" type="text" value="' + v + '" placeholder="' + esc(dica) + '">';
    return '<label class="dg-campo' + (tipo === 'area' ? ' largo' : '') + '"><span>' + rotulo + (obrig ? ' <b>*</b>' : '') + '</span>' + entrada + '</label>';
  }

  function telaForm(erro) {
    if (!est.processo.estado) {
      var ctx = document.querySelector('.ctx-estado');
      if (ctx && ctx.value) est.processo.estado = ctx.value;
    }
    raiz.innerHTML = passos(1) +
      '<div class="dg-caixa">' +
      '<p class="dg-intro">Conte como o processo funciona hoje, do seu jeito. Depois a IA faz algumas perguntas, uma por vez, e monta o diagnóstico com o plano de mudança.</p>' +
      '<div class="dg-grade">' +
      campo('nome', 'Qual é o processo?', 'Ex.: emissão de certidão', 'linha', true) +
      campo('orgao', 'Órgão e setor', 'Ex.: Saúde, setor financeiro') +
      campo('estado', 'Estado', 'Ex.: Amazonas') +
      campo('entrada', 'Quem pede ou começa o processo?', 'Ex.: o cidadão, outro setor') +
      campo('saida', 'O que ele entrega no final?', 'Ex.: a certidão emitida') +
      campo('participantes', 'Quem participa?', 'Ex.: protocolo, chefia, jurídico') +
      campo('etapas', 'Como é hoje, passo a passo', 'Ex.: o pedido chega pelo protocolo, vai para a chefia assinar, depois…', 'area', true) +
      campo('tempo', 'Quanto tempo leva hoje, do pedido à entrega?', 'Ex.: uns 20 dias') +
      campo('volume', 'Quantos pedidos por mês?', 'Ex.: 40 por mês') +
      campo('incomodo', 'O que mais incomoda nesse processo?', 'Ex.: demora, papel demais, pedido que volta incompleto', 'area') +
      '</div>' +
      (erro ? '<p class="dg-erro">' + esc(erro) + '</p>' : '') +
      '<div class="dg-botoes"><button class="btn-primary" id="dg-comecar">Começar o diagnóstico</button></div>' +
      '<p class="dg-priv">Não coloque nomes de pessoas nem dados pessoais. As respostas vão para a IA (Google Gemini) só para montar o diagnóstico; nada fica guardado no servidor, só no seu aparelho.</p>' +
      '</div>';
  }

  function historico() {
    if (!est.respostas.length) return '';
    return '<details class="dg-hist"><summary>Suas respostas (' + est.respostas.length + ')</summary><ol>' +
      est.respostas.map(function (r) { return '<li><b>' + esc(r.pergunta) + '</b><span>' + esc(r.resposta || 'Não sei') + '</span></li>'; }).join('') +
      '</ol></details>';
  }

  function telaPergunta(erro) {
    var q = est.atual;
    raiz.innerHTML = passos(2) +
      '<div class="dg-caixa">' + historico() +
      (q ? '<div class="dg-pergunta">' +
        '<div class="dg-num">Pergunta ' + q.numero + ' de até ' + q.maximo + '</div>' +
        '<h3>' + esc(q.pergunta) + '</h3>' +
        (q.por_que ? '<p class="dg-porque">' + esc(q.por_que) + '</p>' : '') +
        (q.exemplos && q.exemplos.length ? '<div class="dg-chips">' + q.exemplos.map(function (e) { return '<button class="hj-btn" data-dg-ex="' + esc(e) + '">' + esc(e) + '</button>'; }).join('') + '</div>' : '') +
        '<textarea id="dg-resposta" rows="3" placeholder="Sua resposta"></textarea>' +
        (erro ? '<p class="dg-erro">' + esc(erro) + '</p>' : '') +
        '<div class="dg-botoes">' +
          '<button class="btn-primary" id="dg-responder">Responder</button>' +
          '<button class="hj-btn" id="dg-naosei">Não sei</button>' +
          (est.respostas.length >= 3 ? '<button class="hj-btn" id="dg-gerar">Gerar o diagnóstico agora</button>' : '') +
        '</div></div>'
      : '<p class="dg-carregando">' + (erro ? esc(erro) : 'Pensando na próxima pergunta…') + '</p>' +
        (erro ? '<div class="dg-botoes"><button class="btn-primary" id="dg-tentar">Tentar de novo</button></div>' : '')) +
      '<div class="dg-rodape"><button class="dg-link" id="dg-voltar-form">‹ Corrigir o que contei</button><button class="dg-link" id="dg-recomecar">Recomeçar</button></div>' +
      '</div>';
    var t = $('dg-resposta'); if (t && window.matchMedia('(min-width:901px)').matches) t.focus();
  }

  var NOMES_HOR = {'rápida': 'Rápidas (até 30 dias)', 'média': 'Médio prazo (até 6 meses)', 'estrutural': 'Estruturais'};
  function bolinhas(n) { var s = ''; for (var i = 1; i <= 5; i++) s += '<i class="' + (i <= n ? 'on' : '') + '"></i>'; return '<span class="dg-bol" aria-label="' + n + ' de 5">' + s + '</span>'; }
  function classeFluxo(c) { return c === 'agrega valor' ? 'valor' : c === 'necessária' ? 'nec' : 'desp'; }

  function telaRelatorio() {
    var R = est.relatorio, d = new Date(est.data || Date.now());
    var porHor = {};
    (R.recomendacoes || []).forEach(function (r) { (porHor[r.horizonte] = porHor[r.horizonte] || []).push(r); });
    raiz.innerHTML = passos(3) +
      '<div class="dg-caixa dg-rel">' +
      '<div class="dg-rel-topo"><div><div class="dg-num">Diagnóstico de processo · ' + d.toLocaleDateString('pt-BR') + '</div>' +
        '<h3>' + esc(R.titulo) + '</h3>' + (est.processo.orgao ? '<p class="dg-sub">' + esc(est.processo.orgao) + (est.processo.estado ? ' · ' + esc(est.processo.estado) : '') + '</p>' : '') + '</div>' +
        '<div class="dg-nota"><b>' + R.nota_geral + '</b><span>de 5</span><small>' + ['', 'muito burocrático', 'burocrático', 'razoável', 'bom', 'enxuto'][R.nota_geral] + '</small></div></div>' +
      '<div class="dg-acoes-rel"><button class="btn-primary" id="dg-pdf">📄 Baixar em PDF</button><button class="hj-btn" id="dg-conversar">💬 Conversar com a IA sobre o diagnóstico</button></div>' +
      '<h4>Resumo</h4><p>' + esc(R.resumo) + '</p>' +
      '<h4>Como o processo está</h4><ul class="dg-dims">' + (R.dimensoes || []).map(function (x) {
        return '<li><div><b>' + esc(x.nome) + '</b>' + bolinhas(x.nota) + '</div><span>' + esc(x.comentario) + '</span></li>'; }).join('') + '</ul>' +
      '<h4>O fluxo de hoje, etapa por etapa</h4><ol class="dg-fluxo">' + (R.fluxo || []).map(function (f) {
        return '<li class="' + classeFluxo(f.classe) + '"><div><b>' + esc(f.etapa) + '</b><em>' + esc(f.classe) + '</em></div><span>' + esc(f.comentario) + '</span></li>'; }).join('') + '</ol>' +
      '<p class="dg-legenda"><em class="valor">agrega valor</em> o que quem é atendido quer · <em class="nec">necessária</em> exigida por lei ou controle real · <em class="desp">desperdício</em> pode sair ou ser simplificada</p>' +
      (R.desperdicios && R.desperdicios.length ? '<h4>Desperdícios encontrados</h4><ul class="dg-lista">' + R.desperdicios.map(function (x) {
        return '<li><b>' + esc(x.tipo) + ':</b> ' + esc(x.onde) + ' <span>' + esc(x.efeito) + '</span></li>'; }).join('') + '</ul>' : '') +
      (R.causas && R.causas.length ? '<h4>Causas de fundo</h4><ul class="dg-lista">' + R.causas.map(function (x) {
        return '<li><b>' + esc(x.problema) + '</b> <span>Causa: ' + esc(x.causa_raiz) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<h4>Plano de mudança</h4>' + ['rápida', 'média', 'estrutural'].filter(function (h) { return porHor[h]; }).map(function (h) {
        return '<div class="dg-hor"><div class="dg-hor-t">' + NOMES_HOR[h] + '</div><ol>' + porHor[h].map(function (r) {
          return '<li><b>' + esc(r.acao) + '</b><span>' + esc(r.como) + '</span><small>Impacto ' + esc(r.impacto) + ' · esforço ' + esc(r.esforco) + (r.lei ? ' · ' + esc(r.lei) : '') + '</small></li>'; }).join('') + '</ol></div>';
      }).join('') +
      (R.base_legal && R.base_legal.length ? '<h4>Base legal para mudar</h4><ul class="dg-lista">' + R.base_legal.map(function (b) {
        return '<li><a href="' + esc(b.link) + '" target="_blank" rel="noopener">' + esc(b.norma) + ', ' + esc(b.dispositivo) + ' ↗</a> <span>' + esc(b.como_ajuda) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<h4>Como medir o resultado</h4><ul class="dg-lista">' + (R.indicadores || []).map(function (x) {
        return '<li><b>' + esc(x.nome) + '</b> <span>' + esc(x.como_medir) + ' Meta: ' + esc(x.meta) + '</span></li>'; }).join('') + '</ul>' +
      '<h4>Cuidados</h4><ul class="dg-lista">' + (R.cuidados || []).map(function (x) { return '<li><span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="dg-passo"><b>Primeiro passo, ainda esta semana</b><p>' + esc(R.primeiro_passo) + '</p></div>' +
      (R.sugestoes_site && R.sugestoes_site.length ? '<p class="dg-site">No site, ajudam nisso: <b>' + R.sugestoes_site.map(esc).join('</b>, <b>') + '</b>.</p>' : '') +
      '<p class="dg-aviso">Diagnóstico gerado por IA a partir do que você contou, para orientar a conversa e a decisão do gestor. Confira a base legal no texto oficial e, em mudanças de alto impacto, ouça a assessoria jurídica do órgão.</p>' +
      '<div class="dg-rodape"><button class="dg-link" id="dg-refazer">‹ Voltar às perguntas</button><button class="dg-link" id="dg-recomecar">Fazer outro diagnóstico</button></div>' +
      '</div>';
  }

  function telaGerando(erro) {
    raiz.innerHTML = passos(3) + '<div class="dg-caixa"><p class="dg-carregando">' +
      (erro ? esc(erro) : 'Montando o seu diagnóstico… leva uns 15 segundos.') + '</p>' +
      (erro ? '<div class="dg-botoes"><button class="btn-primary" id="dg-gerar">Tentar de novo</button><button class="hj-btn" id="dg-refazer">Voltar às perguntas</button></div>' : '') + '</div>';
  }

  function render() {
    if (est.fase === 'relatorio' && est.relatorio) telaRelatorio();
    else if (est.fase === 'perguntas') telaPergunta();
    else telaForm();
  }

  // ---------- fluxo ----------

  async function proximaPergunta() {
    est.atual = null; telaPergunta();
    try {
      var j = await chamar({acao: 'pergunta', processo: est.processo, respostas: est.respostas});
      if (j.pronto) return gerar();
      est.atual = j; gravar(); telaPergunta();
    } catch (e) { telaPergunta(e.message); }
  }

  async function gerar() {
    est.fase = 'gerando'; telaGerando();
    raiz.scrollIntoView({behavior: 'smooth', block: 'start'});
    try {
      var j = await chamar({acao: 'relatorio', processo: est.processo, respostas: est.respostas});
      est.relatorio = j.relatorio; est.fase = 'relatorio'; est.data = Date.now(); gravar(); telaRelatorio();
      raiz.scrollIntoView({behavior: 'smooth', block: 'start'});
    } catch (e) { telaGerando(e.message); }
  }

  function responder(texto) {
    if (!est.atual) return;
    est.respostas.push({pergunta: est.atual.pergunta, resposta: texto});
    gravar(); proximaPergunta();
  }

  raiz.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'dg-comecar') {
      CAMPOS.forEach(function (c) { var el = $('dg-' + c); if (el) est.processo[c] = el.value.trim(); });
      gravar();
      if (!est.processo.nome || !est.processo.etapas) return telaForm('Conte pelo menos qual é o processo e como ele é hoje, passo a passo.');
      if (!consentido()) { var cb = $('consent-banner'); if (cb) cb.classList.remove('hidden'); return telaForm('Para usar a IA, aceite o aviso de privacidade no rodapé da tela.'); }
      est.fase = 'perguntas'; est.respostas = []; est.relatorio = null; gravar(); proximaPergunta();
    }
    else if (b.dataset.dgEx) { var t = $('dg-resposta'); t.value = t.value ? t.value + ' ' + b.dataset.dgEx : b.dataset.dgEx; t.focus(); }
    else if (b.id === 'dg-responder') { var v = $('dg-resposta').value.trim(); if (!v) return telaPergunta('Escreva uma resposta ou toque em "Não sei".'); responder(v); }
    else if (b.id === 'dg-naosei') responder('');
    else if (b.id === 'dg-gerar') gerar();
    else if (b.id === 'dg-tentar') proximaPergunta();
    else if (b.id === 'dg-voltar-form') { est.fase = 'form'; gravar(); telaForm(); }
    else if (b.id === 'dg-refazer') { est.fase = 'perguntas'; gravar(); if (est.atual) telaPergunta(); else proximaPergunta(); }
    else if (b.id === 'dg-recomecar') {
      if (!confirm('Começar um diagnóstico novo? O atual será apagado deste aparelho.')) return;
      est = {fase: 'form', processo: {}, respostas: [], atual: null, relatorio: null}; gravar(); telaForm();
    }
    else if (b.id === 'dg-pdf') baixarPdf(b);
    else if (b.id === 'dg-conversar') {
      var R = est.relatorio;
      var txt = 'Fiz o diagnóstico do processo "' + est.processo.nome + '". Resumo: ' + R.resumo + ' Quero ajuda para colocar em prática o primeiro passo: ' + R.primeiro_passo;
      if (typeof window.preencher === 'function') window.preencher(txt); else location.hash = '#ferramenta';
    }
  });

  // ---------- PDF (jsPDF, montado no aparelho) ----------

  function carregarJsPdf() {
    if (window.jspdf) return Promise.resolve();
    return new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      s.onload = ok; s.onerror = function () { falha(new Error('Não consegui carregar o gerador de PDF. Verifique a internet.')); };
      document.head.appendChild(s);
    });
  }
  // As fontes-padrão do PDF só têm o alfabeto latino: tira emojis e símbolos fora dele.
  function pdfTexto(t) {
    return String(t == null ? '' : t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
      .replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '').replace(/[ \t]+/g, ' ').trim();
  }

  async function baixarPdf(botao) {
    var rot = botao.textContent; botao.disabled = true; botao.textContent = '⏳ Preparando o PDF…';
    try {
      await carregarJsPdf();
      var doc = montarPdf(est.relatorio);
      var nome = 'diagnostico-' + (est.processo.nome || 'processo').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) + '.pdf';
      var blob = doc.output('blob'), arq = new File([blob], nome, {type: 'application/pdf'});
      if (navigator.canShare && navigator.canShare({files: [arq]}) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        try { await navigator.share({files: [arq], title: 'Diagnóstico — DesburocratizaIA'}); } catch (e) {}
      } else doc.save(nome);
    } catch (e) { alert(e.message); }
    botao.disabled = false; botao.textContent = rot;
  }

  var COR = {noite: [16, 18, 35], marinho: [26, 30, 57], ouro: [195, 169, 90], ouroEsc: [138, 116, 50], tinta: [20, 22, 43], cinza: [95, 97, 115],
    claro: [246, 240, 222], valor: [46, 125, 80], nec: [138, 116, 50], desp: [142, 45, 55]};

  function montarPdf(R) {
    var doc = new window.jspdf.jsPDF({unit: 'mm', format: 'a4'});
    var W = 210, H = 297, M = 18, L = W - 2 * M, y = 0, BASE = H - 20;
    var data = new Date(est.data || Date.now()).toLocaleDateString('pt-BR');
    function cor(c) { doc.setTextColor(c[0], c[1], c[2]); }
    function fonte(estilo, tam) { doc.setFont('helvetica', estilo); doc.setFontSize(tam); }
    function altura(linhas, tam, ent) { return linhas.length * tam * 0.3528 * (ent || 1.45); }
    function cabecalhoPagina() {
      doc.setFillColor(COR.noite[0], COR.noite[1], COR.noite[2]); doc.rect(0, 0, W, 12, 'F');
      doc.setFillColor(COR.ouro[0], COR.ouro[1], COR.ouro[2]); doc.rect(0, 12, W, 0.8, 'F');
      fonte('bold', 9); doc.setTextColor(255, 255, 255); doc.text('Desburocratiza', M, 7.8);
      var w = doc.getTextWidth('Desburocratiza'); cor(COR.ouro); doc.text('IA', M + w, 7.8);
      fonte('normal', 8); doc.setTextColor(217, 214, 228); doc.text(pdfTexto(R.titulo), W - M, 7.8, {align: 'right', maxWidth: 120});
      y = 22;
    }
    // texto justificado: distribui a sobra da linha entre as palavras (a última linha fica à esquerda)
    function linhaJusta(ln, x, yy, larg, justificar) {
      var palavras = ln.trim().split(' ');
      if (!justificar || palavras.length < 2) { doc.text(ln, x, yy); return; }
      var soma = palavras.reduce(function (t, w) { return t + doc.getTextWidth(w); }, 0);
      var espaco = (larg - soma) / (palavras.length - 1);
      if (espaco > doc.getTextWidth(' ') * 6) { doc.text(ln, x, yy); return; }
      palavras.forEach(function (w) { doc.text(w, x, yy); x += doc.getTextWidth(w) + espaco; });
    }
    function novaPagina() { doc.addPage(); cabecalhoPagina(); }
    function cabe(h) { if (y + h > BASE) novaPagina(); }
    function paragrafo(t, opc) {
      opc = opc || {}; var tam = opc.tam || 10, x = M + (opc.recuo || 0), larg = L - (opc.recuo || 0);
      fonte(opc.estilo || 'normal', tam); cor(opc.cor || COR.tinta);
      var linhas = doc.splitTextToSize(pdfTexto(t), larg);
      linhas.forEach(function (ln, i) {
        cabe(tam * 0.3528 * 1.45); fonte(opc.estilo || 'normal', tam); cor(opc.cor || COR.tinta);
        var ultima = i === linhas.length - 1;
        linhaJusta(ln, x, y + tam * 0.3528, larg, opc.justo !== false && !ultima);
        y += tam * 0.3528 * 1.45;
      });
      y += opc.depois == null ? 2 : opc.depois;
    }
    function titulo(t) {
      cabe(16); y += 3;
      fonte('bold', 9); cor(COR.ouroEsc); doc.text(pdfTexto(t).toUpperCase(), M, y + 3, {charSpace: 0.4});
      doc.setDrawColor(COR.ouro[0], COR.ouro[1], COR.ouro[2]); doc.setLineWidth(0.3); doc.line(M, y + 5, M + L, y + 5);
      y += 9;
    }
    function bolinhas(n, x, yy) {
      for (var i = 1; i <= 5; i++) {
        if (i <= n) { doc.setFillColor(COR.ouroEsc[0], COR.ouroEsc[1], COR.ouroEsc[2]); doc.circle(x + (i - 1) * 4, yy, 1.3, 'F'); }
        else { doc.setDrawColor(200, 196, 180); doc.setLineWidth(0.3); doc.circle(x + (i - 1) * 4, yy, 1.3, 'S'); }
      }
    }
    function item(rotulo, texto, opc) {
      opc = opc || {};
      var recuo = 6;
      fonte('bold', 10); var lr = doc.splitTextToSize(pdfTexto(rotulo), L - recuo);
      fonte('normal', 9.5); var lt = texto ? doc.splitTextToSize(pdfTexto(texto), L - recuo) : [];
      cabe(altura(lr, 10) + Math.min(altura(lt, 9.5), 12) + 2);
      if (opc.marca) { doc.setFillColor(opc.marca[0], opc.marca[1], opc.marca[2]); doc.rect(M, y + 0.6, 2.2, 2.2, 'F'); }
      if (opc.numero) { fonte('bold', 10); cor(COR.ouroEsc); doc.text(String(opc.numero), M, y + 3.5); }
      paragrafo(rotulo, {estilo: 'bold', tam: 10, recuo: recuo, depois: 0.6, justo: false});
      if (opc.meta) paragrafo(opc.meta, {tam: 8.5, cor: opc.corMeta || COR.cinza, recuo: recuo, depois: 0.6, justo: false});
      if (texto) paragrafo(texto, {tam: 9.5, cor: [55, 58, 78], recuo: recuo, depois: 3});
      else y += 2;
    }

    // capa (primeira página)
    doc.setFillColor(COR.noite[0], COR.noite[1], COR.noite[2]); doc.rect(0, 0, W, 46, 'F');
    doc.setFillColor(COR.ouro[0], COR.ouro[1], COR.ouro[2]); doc.rect(0, 46, W, 1.2, 'F');
    fonte('bold', 18); doc.setTextColor(255, 255, 255); doc.text('Desburocratiza', M, 18);
    var w0 = doc.getTextWidth('Desburocratiza'); cor(COR.ouro); doc.text('IA', M + w0, 18);
    fonte('normal', 9); doc.setTextColor(217, 214, 228); doc.text('DIAGNÓSTICO DE PROCESSO', M, 25, {charSpace: 0.6});
    fonte('bold', 15); doc.setTextColor(255, 255, 255);
    var lt0 = doc.splitTextToSize(pdfTexto(R.titulo), L - 34); doc.text(lt0.slice(0, 2), M, 34);
    // nota geral no canto
    doc.setFillColor(COR.marinho[0], COR.marinho[1], COR.marinho[2]); doc.roundedRect(W - M - 28, 10, 28, 28, 3, 3, 'F');
    fonte('bold', 22); cor(COR.ouro); doc.text(String(R.nota_geral), W - M - 14, 24, {align: 'center'});
    fonte('normal', 7.5); doc.setTextColor(217, 214, 228); doc.text('de 5', W - M - 14, 29, {align: 'center'});
    doc.text(['', 'muito burocrático', 'burocrático', 'razoável', 'bom', 'enxuto'][R.nota_geral], W - M - 14, 34, {align: 'center'});
    y = 56;
    var info = [est.processo.orgao, est.processo.estado, 'Gerado em ' + data].filter(Boolean).join('  ·  ');
    paragrafo(info, {tam: 9, cor: COR.cinza, justo: false, depois: 4});

    titulo('Resumo'); paragrafo(R.resumo, {tam: 10.5, depois: 3});

    titulo('Como o processo está');
    (R.dimensoes || []).forEach(function (x) {
      fonte('normal', 9.5); var lc = doc.splitTextToSize(pdfTexto(x.comentario), L - 62);
      cabe(altura(lc, 9.5) + 3);
      fonte('bold', 10); cor(COR.tinta); doc.text(pdfTexto(x.nome), M, y + 3.5);
      bolinhas(x.nota, M + 2, y + 8.3);
      fonte('normal', 9.5); cor([55, 58, 78]); doc.text(lc, M + 62, y + 3.5);
      y += Math.max(altura(lc, 9.5), 11) + 2;
    });

    titulo('O fluxo de hoje, etapa por etapa');
    (R.fluxo || []).forEach(function (f, i) {
      var c = COR[classeFluxo(f.classe)];
      item((i + 1) + '. ' + f.etapa, f.comentario, {marca: c, meta: f.classe.toUpperCase(), corMeta: c});
    });
    paragrafo('Agrega valor: o que quem é atendido quer. Necessária: exigida por lei ou controle real. Desperdício: pode sair ou ser simplificada.', {tam: 8.5, cor: COR.cinza, justo: false, depois: 2});

    if (R.desperdicios && R.desperdicios.length) {
      titulo('Desperdícios encontrados');
      R.desperdicios.forEach(function (x) { item(x.tipo + ': ' + x.onde, x.efeito, {marca: COR.desp}); });
    }
    if (R.causas && R.causas.length) {
      titulo('Causas de fundo');
      R.causas.forEach(function (x) { item(x.problema, 'Causa: ' + x.causa_raiz, {marca: COR.ouroEsc}); });
    }

    titulo('Plano de mudança');
    var n = 0;
    ['rápida', 'média', 'estrutural'].forEach(function (h) {
      var lista = (R.recomendacoes || []).filter(function (r) { return r.horizonte === h; });
      if (!lista.length) return;
      cabe(14); fonte('bold', 9.5); cor(COR.marinho);
      doc.setFillColor(COR.claro[0], COR.claro[1], COR.claro[2]); doc.rect(M, y, L, 6.5, 'F');
      doc.text(pdfTexto(NOMES_HOR[h]), M + 2.5, y + 4.4); y += 9.5;
      lista.forEach(function (r) {
        n++;
        item(r.acao, r.como, {numero: n, meta: 'Impacto ' + r.impacto + '  ·  esforço ' + r.esforco + (r.lei ? '  ·  ' + r.lei : '')});
      });
    });

    if (R.base_legal && R.base_legal.length) {
      titulo('Base legal para mudar');
      R.base_legal.forEach(function (b) { item(b.norma + ', ' + b.dispositivo, b.como_ajuda + ' Texto oficial: ' + b.link, {marca: COR.ouroEsc}); });
    }

    titulo('Como medir o resultado');
    (R.indicadores || []).forEach(function (x) { item(x.nome, x.como_medir + ' Meta: ' + x.meta, {marca: COR.marinho}); });

    titulo('Cuidados');
    (R.cuidados || []).forEach(function (x) { item(x, '', {marca: COR.desp}); });

    // primeiro passo em destaque
    fonte('normal', 10); var lp = doc.splitTextToSize(pdfTexto(R.primeiro_passo), L - 10);
    var hp = altura(lp, 10) + 13; cabe(hp + 4); y += 3;
    doc.setFillColor(COR.claro[0], COR.claro[1], COR.claro[2]); doc.rect(M, y, L, hp, 'F');
    doc.setFillColor(COR.ouro[0], COR.ouro[1], COR.ouro[2]); doc.rect(M, y, 1.4, hp, 'F');
    fonte('bold', 9); cor(COR.ouroEsc); doc.text('PRIMEIRO PASSO, AINDA ESTA SEMANA', M + 5, y + 6, {charSpace: 0.4});
    fonte('normal', 10); cor(COR.tinta); doc.text(lp, M + 5, y + 11.5);
    y += hp + 5;

    if (R.sugestoes_site && R.sugestoes_site.length)
      paragrafo('No site desburocratizaia.com.br, ajudam nisso: ' + R.sugestoes_site.join(', ') + '.', {tam: 9, cor: COR.cinza, justo: false});
    paragrafo('Diagnóstico gerado por IA a partir do que foi informado, para orientar a conversa e a decisão do gestor. Confira a base legal no texto oficial e, em mudanças de alto impacto, ouça a assessoria jurídica do órgão.', {tam: 8.5, cor: COR.cinza});

    // anexo: o que foi informado
    novaPagina();
    titulo('Anexo: o que foi informado');
    [['Processo', 'nome'], ['Órgão e setor', 'orgao'], ['Estado', 'estado'], ['Quem pede ou começa', 'entrada'], ['O que entrega no final', 'saida'],
      ['Quem participa', 'participantes'], ['Como é hoje', 'etapas'], ['Tempo total', 'tempo'], ['Volume', 'volume'], ['O que mais incomoda', 'incomodo']]
      .forEach(function (c) { if (est.processo[c[1]]) item(c[0], est.processo[c[1]]); });
    est.respostas.forEach(function (r, i) { item('Pergunta ' + (i + 1) + ': ' + r.pergunta, r.resposta || 'Não soube responder.'); });

    // rodapé com página
    var total = doc.getNumberOfPages();
    for (var p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setDrawColor(220, 216, 200); doc.setLineWidth(0.2); doc.line(M, H - 13, W - M, H - 13);
      fonte('normal', 7.5); cor(COR.cinza);
      doc.text('desburocratizaia.com.br  ·  Diagnóstico de processo  ·  ' + data, M, H - 8.5);
      doc.text('Página ' + p + ' de ' + total, W - M, H - 8.5, {align: 'right'});
    }
    return doc;
  }

  render();
})();
