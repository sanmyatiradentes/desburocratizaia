// DesburocratizaIA — quatro lembretes diários, cada um no seu horário (📖 leitura, 🛠️ ferramenta,
// ⚖️ lei a seu favor e 🧭 passo da trilha) e a tela "Seu dia" em cartões que se passam com o dedo.
// O servidor (api/push) guarda só o endereço de entrega do aparelho, os horários, o fuso
// e a trilha com o passo dela; nada que identifique a pessoa.

(function () {
  var C = window.DESBURO_CONTEUDO;
  if (!C) return;

  var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  var TIPOS = [
    {id: 'leitura', icone: '📖', nome: 'Leitura do dia', expl: 'Um texto curto sobre Lean, processos, kaizen, inovação, pessoas ou lei, com uma ação para hoje.', padrao: '07:00'},
    {id: 'ferramenta', icone: '🛠️', nome: 'Ferramenta do dia', expl: 'Uma ferramenta prática com o passo a passo e o cuidado para não engessar.', padrao: '10:00'},
    {id: 'lei', icone: '⚖️', nome: 'A lei a seu favor', expl: 'Um dispositivo legal conferido no Planalto, como usar e o limite dele.', padrao: '14:00'},
    {id: 'trilha', icone: '🧭', nome: 'Trilha de 21 dias', expl: 'O passo do dia da sua trilha. Não avisa se você já fez o passo de hoje.', padrao: '08:00'},
  ];
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function ler(chave, padrao) {
    try { var v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; }
  }
  function gravar(chave, v) { try { localStorage.setItem(chave, JSON.stringify(v)); } catch (e) {} }
  function hojeLocal() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function chaveData(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // Mesmo índice de js/hoje.js e do servidor: dias desde 1/1/2026.
  function numeroDia() { return Math.round((hojeLocal() - new Date(2026, 0, 1)) / 86400000); }
  function indice(lista, n) { return ((n % lista.length) + lista.length) % lista.length; }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function lista(partes) { return partes.join(', ').replace(/, ([^,]*)$/, ' e $1'); }

  // Os quatro lembretes, cada um com horário e liga/desliga.
  function config() {
    var c = ler('dbia_lembretes', {}) || {}, out = {};
    TIPOS.forEach(function (t) {
      var x = c[t.id] || {};
      out[t.id] = {on: x.on !== false, hora: x.hora || t.padrao};
    });
    return out;
  }

  // ---------- Trilhas (estado em 'dbia_trilhas', o mesmo de js/hoje.js) ----------

  function estadoTrilhas() { return ler('dbia_trilhas', {}); }
  // Trilhas em andamento, a mais recente primeiro.
  function trilhasAtivas() {
    var est = estadoTrilhas(), l = [];
    C.trilhas.forEach(function (t) {
      var s = est[t.id];
      if (!s || s.feitos.length >= 21) return;
      l.push({t: t, s: s, ultimo: [s.feitos[s.feitos.length - 1] || s.inicio || '', s.escolhida || ''].sort().pop()});
    });
    return l.sort(function (a, b) { return a.ultimo < b.ultimo ? 1 : -1; });
  }
  // A do lembrete: a mais recente que ainda tem passo para hoje (senão, a mais recente).
  function trilhaAtiva() {
    var l = trilhasAtivas(), hoje = chaveData(hojeLocal());
    return l.filter(function (x) { return x.s.feitos.indexOf(hoje) === -1; })[0] || l[0] || null;
  }
  function trilhaConcluida() {
    var est = estadoTrilhas(), melhor = null;
    C.trilhas.forEach(function (t) {
      var s = est[t.id];
      if (!s || s.feitos.length < 21) return;
      var ultimo = s.feitos[s.feitos.length - 1] || '';
      if (!melhor || ultimo > melhor.ultimo) melhor = {t: t, s: s, ultimo: ultimo};
    });
    return melhor;
  }
  function escolherTrilha(id) {
    var est = estadoTrilhas();
    if (!est[id] || est[id].feitos.length >= 21) est[id] = {inicio: chaveData(hojeLocal()), feitos: []};
    est[id].escolhida = new Date().toISOString();
    gravar('dbia_trilhas', est);
    document.dispatchEvent(new CustomEvent('dbia:trilhas'));
  }
  // Até 3 trilhas para começar: primeiro as nunca feitas, depois as concluídas.
  function sugestoesTrilha() {
    var est = estadoTrilhas();
    var novas = C.trilhas.filter(function (t) { return !est[t.id]; });
    var feitas = C.trilhas.filter(function (t) { return est[t.id] && est[t.id].feitos.length >= 21; });
    return novas.concat(feitas).slice(0, 3);
  }
  function cartaoEscolherTrilha(titulo, texto) {
    return '<div class="md-capa"><h2>' + titulo + '</h2><p>' + texto + '</p>' + sugestoesTrilha().map(function (t) {
      return '<div class="md-sugestao"><b>' + esc(t.nome) + '</b><span>' + esc(t.subtitulo) + '</span>' +
        '<button class="hj-btn" data-md-comecar="' + esc(t.id) + '">Começar</button></div>';
    }).join('') + '</div>';
  }
  function cartaoTrilhas() {
    var est = estadoTrilhas();
    return '<div class="hj-tag">🧭 Suas trilhas</div><h3 class="hj-tit">Incluir ou trocar trilha</h3>' +
      '<p>Você pode fazer mais de uma ao mesmo tempo.</p>' +
      C.trilhas.map(function (t) {
        var s = est[t.id], n = s ? s.feitos.length : 0, situacao, botao;
        if (!s) { situacao = 'Nova'; botao = '<button class="hj-btn" data-md-comecar="' + esc(t.id) + '">Incluir</button>'; }
        else if (n >= 21) { situacao = '✓ Concluída'; botao = '<button class="hj-btn discreto" data-md-comecar="' + esc(t.id) + '">Refazer</button>'; }
        else { situacao = 'Em andamento · dia ' + Math.min(n + 1, 21); botao = ''; }
        return '<div class="md-sugestao' + (s && n < 21 ? ' ativa' : '') + '"><b>' + esc(t.nome) + '</b><span>' + esc(situacao) + ' · ' + esc(t.subtitulo) + '</span>' + botao + '</div>';
      }).join('');
  }

  // ---------- Ouvir: áudio gravado (conteudo/audios.js) ou, na falta, a voz do aparelho ----------

  var falando = null, tocador = null;
  function vozPt() {
    var vozes = speechSynthesis.getVoices().filter(function (v) { return /^pt(-|_)BR/i.test(v.lang); });
    // versões "Aprimorada"/"Premium" (baixadas nos Ajustes do iPhone) soam bem menos robóticas
    var boa = vozes.filter(function (x) { return /aprimorad|enhanced|premium|natural|neural/i.test(x.name); })[0];
    if (boa) return boa;
    var pref = ['Luciana', 'Google português do Brasil', 'Francisca', 'Thalita', 'Microsoft Maria'];
    for (var i = 0; i < pref.length; i++) {
      var v = vozes.filter(function (x) { return x.name.indexOf(pref[i]) === 0; })[0];
      if (v) return v;
    }
    return vozes[0] || null;
  }
  function urlAudio(chave) {
    var A = window.DBIA_AUDIOS;
    return A && A.a && A.a[chave] ? A.base + A.a[chave] + '.mp3' : null;
  }
  function pararFala() {
    if (tocador) { tocador.pause(); tocador.onended = tocador.onerror = null; tocador = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (falando) { falando.textContent = '🎧 Ouvir'; falando.classList.remove('falando'); }
    falando = null;
  }
  var elAudio = null;  // um só tocador, reaproveitado: o iPhone bloqueia tocadores novos fora do toque
  function obterAudio() { if (!elAudio) elAudio = new Audio(); return elAudio; }
  // aoTerminar: usado pelo "Ouvir tudo" para seguir ao próximo cartão
  function ouvirCartao(botao, aoTerminar) {
    var era = falando === botao;
    if (!aoTerminar) pararTudo();  // tocar no Ouvir de um cartão interrompe o "Ouvir tudo"
    pararFala();
    if (era) return;
    var url = urlAudio(botao.dataset.mdOuvir);
    if (!url) { vozDoAparelho(botao, aoTerminar); return; }
    tocador = obterAudio();
    tocador.src = url;
    falando = botao; botao.textContent = '⏹ Parar'; botao.classList.add('falando');
    tocador.onended = function () { if (falando === botao) { pararFala(); if (aoTerminar) aoTerminar(); } };
    tocador.onerror = function () { pararFala(); vozDoAparelho(botao, aoTerminar); };  // sem internet: voz do celular
    tocador.play().catch(function () { pararFala(); vozDoAparelho(botao, aoTerminar); });
  }
  function vozDoAparelho(botao, aoTerminar) {
    if (!('speechSynthesis' in window)) { alert('Seu aparelho não tem leitura em voz alta.'); return; }
    var copia = botao.closest('.md-card').cloneNode(true);
    [].forEach.call(copia.querySelectorAll('button, .tr-msg'), function (x) { x.remove(); });
    var texto = copia.innerText.replace(/[📖🛠️⚖️🧭↗]/gu, ' ').replace(/·/g, ',');
    var frases = (texto.match(/[^.!?…\n]+[.!?…]*/g) || []).map(function (f) { return f.trim(); }).filter(Boolean);
    var voz = vozPt();
    falando = botao; botao.textContent = '⏹ Parar'; botao.classList.add('falando');
    frases.forEach(function (f, i) {
      var u = new SpeechSynthesisUtterance(f);
      u.lang = 'pt-BR'; u.rate = 0.98;
      if (voz) u.voice = voz;
      if (i === frases.length - 1) u.onend = function () { if (falando === botao) { pararFala(); if (aoTerminar) aoTerminar(); } };
      speechSynthesis.speak(u);
    });
  }
  if ('speechSynthesis' in window) speechSynthesis.getVoices();

  // "Ouvir tudo": lê os cartões em sequência, a partir do que está na tela, passando sozinho.
  var tudoAtivo = false;
  function botaoTudo(ativo) {
    var b = $('md-tudo');
    if (b) { b.textContent = ativo ? '⏹ Parar' : '🎧 Ouvir tudo'; b.classList.toggle('falando', ativo); }
  }
  function pararTudo() { if (tudoAtivo) { tudoAtivo = false; botaoTudo(false); } }
  function ouvirTudo() {
    if (tudoAtivo) { pararTudo(); pararFala(); return; }
    var botoes = [].slice.call(document.querySelectorAll('#md-trilho [data-md-ouvir]'));
    if (!botoes.length) return;
    var cards = [].slice.call(document.querySelectorAll('#md-trilho .md-card'));
    var inicio = cartaoAtual(), i = 0;
    while (i < botoes.length && cards.indexOf(botoes[i].closest('.md-card')) < inicio) i++;
    if (i >= botoes.length) i = 0;
    tudoAtivo = true; botaoTudo(true);
    (function seguir() {
      if (!tudoAtivo || $('meu-dia').hidden) return;
      if (i >= botoes.length) { pararTudo(); return; }
      var b = botoes[i++], t = $('md-trilho');
      t.scrollTo({left: cards.indexOf(b.closest('.md-card')) * t.clientWidth, behavior: 'smooth'});
      ouvirCartao(b, seguir);
    })();
  }

  // ---------- Compartilhar no story (Instagram) ou status (WhatsApp) ----------
  // Monta uma imagem 1080×1920 com a mensagem do cartão e abre o compartilhamento do celular.

  function dadosDaChave(chave) {
    var p = chave.split(':'), i = Number(p[p.length - 1]);
    if (p[0] === 'lt') { var lt = C.leituras[i]; return {tag: 'LEITURA DO DIA · ' + String(lt.eixo).toUpperCase(), titulo: lt.tema, texto: lt.frase || lt.pratica, rodape: lt.fonte, italico: !!lt.frase}; }
    if (p[0] === 'fer') { var f = C.ferramentas[i]; return {tag: 'FERRAMENTA DO DIA', titulo: f.nome, texto: f.em_uma_frase, rodape: f.origem}; }
    if (p[0] === 'lei') { var l = C.leis[i]; return {tag: 'A LEI A SEU FAVOR', titulo: l.norma, texto: l.o_que_diz, rodape: l.dispositivo}; }
    if (p[0] === 'tri') {
      var t = C.trilhas.filter(function (x) { return x.id === p[1]; })[0], dia = t.dias[i];
      return {tag: 'TRILHA · ' + t.nome.toUpperCase(), titulo: 'Dia ' + (i + 1) + ': ' + dia.titulo, texto: dia.acao, rodape: '21 dias para desburocratizar um hábito'};
    }
    return null;
  }

  function quebrar(ctx, texto, largura) {
    var palavras = String(texto).split(/\s+/), linhas = [], linha = '';
    palavras.forEach(function (w) {
      var teste = linha ? linha + ' ' + w : w;
      if (ctx.measureText(teste).width > largura && linha) { linhas.push(linha); linha = w; } else linha = teste;
    });
    if (linha) linhas.push(linha);
    return linhas;
  }

  function carregarImagem(src) {
    return new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; });
  }

  var SERIF = '"Playfair Display", Georgia, serif', SANS = '"Montserrat", Arial, sans-serif', OURO = '#C9A84C';
  // Escreve uma linha justificada: distribui a sobra entre as palavras (última linha do parágrafo fica à esquerda).
  function linhaJustificada(ctx, linha, x, y, largura, justificar) {
    var palavras = linha.split(' ');
    if (!justificar || palavras.length < 2) { ctx.fillText(linha, x, y); return; }
    var soma = palavras.reduce(function (t, w) { return t + ctx.measureText(w).width; }, 0);
    var espaco = (largura - soma) / (palavras.length - 1);
    if (espaco > ctx.measureText(' ').width * 8) { ctx.fillText(linha, x, y); return; }  // só não estica linha curtíssima
    palavras.forEach(function (w) { ctx.fillText(w, x, y); x += ctx.measureText(w).width + espaco; });
  }
  async function carregarFontes() {
    try { await Promise.all([document.fonts.load('700 80px "Playfair Display"'), document.fonts.load('italic 600 70px "Playfair Display"'),
      document.fonts.load('800 60px "Montserrat"'), document.fonts.load('600 40px "Montserrat"'), document.fonts.load('400 40px "Montserrat"')]); } catch (e) {}
  }
  // fundo da marca: azul-marinho, faixa dourada, moldura fina, logo e nome
  function fundoStory(ctx, W, H, logo) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0B0D1A'); g.addColorStop(0.55, '#101223'); g.addColorStop(1, '#1F2547');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = OURO; ctx.fillRect(0, 0, W, 14);
    ctx.strokeStyle = 'rgba(201,168,76,.22)'; ctx.lineWidth = 3; ctx.strokeRect(50, 80, W - 100, H - 160);
    if (logo) ctx.drawImage(logo, 90, 150, 120, 120);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = '800 56px ' + SANS;
    ctx.fillStyle = '#fff'; ctx.fillText('Desburocratiza', 235, 212); var w = ctx.measureText('Desburocratiza').width;
    ctx.fillStyle = OURO; ctx.fillText('IA', 235 + w, 212);
  }

  async function imagemStory(dados) {
    var W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    await carregarFontes();
    fundoStory(ctx, W, H, await carregarImagem('/assets/icone-192.png'));
    var M = 110, L = W - 2 * M;
    ctx.textBaseline = 'alphabetic';
    var tam = dados.italico ? 66 : 54;
    function bloco(y, desenhar) {
      ctx.fillStyle = OURO; ctx.font = '700 32px ' + SANS;
      quebrar(ctx, dados.tag, L).forEach(function (ln) { if (desenhar) ctx.fillText(ln, M, y); y += 46; });
      y += 30;
      if (dados.titulo) {
        ctx.fillStyle = '#fff'; ctx.font = '700 76px ' + SERIF;
        quebrar(ctx, dados.titulo, L).forEach(function (ln) { if (desenhar) ctx.fillText(ln, M, y + 56); y += 92; });
        y += 60;
      }
      ctx.font = (dados.italico ? 'italic 600 ' + tam + 'px ' + SERIF : '400 ' + tam + 'px ' + SANS);
      ctx.fillStyle = 'rgba(255,255,255,.93)';
      var lt = quebrar(ctx, dados.texto, L);
      lt.forEach(function (ln, k) { if (desenhar) linhaJustificada(ctx, ln, M, y + tam, L, k < lt.length - 1); y += tam * 1.45; });
      if (dados.rodape) {
        y += 40; ctx.fillStyle = OURO; ctx.font = '600 34px ' + SANS;
        quebrar(ctx, dados.rodape, L).forEach(function (ln) { if (desenhar) ctx.fillText(ln, M, y + 34); y += 48; });
      }
      return y;
    }
    var TOPO = 380, BASE = 1600;
    while (tam > 30 && bloco(0, false) > BASE - TOPO) tam -= 2;
    var altura = bloco(0, false);
    bloco(TOPO + Math.max(0, (BASE - TOPO - altura) / 2), true);  // centralizado na altura
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 36px ' + SANS; ctx.textAlign = 'center';
    ctx.fillText('desburocratizaia.com.br', W / 2, 1760);
    return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); });
  }

  // ---------- Texto completo: várias imagens de story numeradas (1/3, 2/3…) + o texto escrito ----------

  function textoCompleto(chave) {
    var p = chave.split(':'), i = Number(p[p.length - 1]), d;
    if (p[0] === 'lt') { d = C.leituras[i]; return {tag: 'LEITURA DO DIA · ' + String(d.eixo).toUpperCase(), partes: [['titulo', d.tema], ['fonte', d.fonte],
      ['texto', d.ideia], ['rotulo', 'NA PRÁTICA, HOJE'], ['texto', d.pratica], ['rotulo', 'PARA PENSAR'], ['frase', d.pergunta], ['frase', d.frase]]}; }
    if (p[0] === 'fer') { d = C.ferramentas[i]; return {tag: 'FERRAMENTA DO DIA', partes: [['titulo', d.nome], ['fonte', d.origem],
      ['frase', d.em_uma_frase], ['rotulo', 'COMO USAR']].concat(d.como_usar.map(function (x, k) { return ['texto', (k + 1) + '. ' + x]; }))
      .concat([['rotulo', 'EXEMPLO'], ['texto', d.exemplo], ['rotulo', 'CUIDADO PARA NÃO ENGESSAR'], ['texto', d.armadilha]])}; }
    if (p[0] === 'lei') { d = C.leis[i]; return {tag: 'A LEI A SEU FAVOR', link: d.link, partes: [['titulo', d.norma], ['fonte', d.dispositivo],
      ['texto', d.o_que_diz], ['rotulo', 'COMO USAR'], ['texto', d.como_usar], ['rotulo', 'LIMITE'], ['texto', d.limite]]}; }
    if (p[0] === 'tri') {
      var t = C.trilhas.filter(function (x) { return x.id === p[1]; })[0]; d = t.dias[i];
      return {tag: 'TRILHA · ' + t.nome.toUpperCase(), partes: [['titulo', 'Dia ' + (i + 1) + ' de 21: ' + d.titulo],
        ['texto', d.acao], ['rotulo', 'POR QUÊ'], ['texto', d.por_que]]};
    }
    return null;
  }

  var ESTILO = {
    titulo: {fonte: '700 70px ' + SERIF, cor: '#fff', alt: 84, antes: 0, depois: 26},
    frase: {fonte: 'italic 600 46px ' + SERIF, cor: '#fff', alt: 62, antes: 10, depois: 24},
    texto: {fonte: '400 38px ' + SANS, cor: 'rgba(255,255,255,.92)', alt: 56, antes: 6, depois: 22},
    rotulo: {fonte: '700 30px ' + SANS, cor: OURO, alt: 44, antes: 24, depois: 6},
    fonte: {fonte: '600 32px ' + SANS, cor: OURO, alt: 44, antes: 0, depois: 24},
  };

  async function imagensTextoCompleto(dados) {
    var W = 1080, H = 1920, M = 110, L = W - 2 * M, TOPO = 400, BASE = 1660;
    await carregarFontes();
    var med = document.createElement('canvas').getContext('2d');
    // monta as linhas e divide em páginas
    var paginas = [[]], y = TOPO;
    dados.partes.forEach(function (parte) {
      var st = ESTILO[parte[0]];
      med.font = st.fonte;
      var linhas = quebrar(med, parte[1], L);
      y += st.antes;
      linhas.forEach(function (ln, k) {
        var extra = (parte[0] === 'rotulo' && k === 0) ? 1 : 0;  // rótulo não fica sozinho no fim da página
        if (y + st.alt * (1 + extra) > BASE) { paginas.push([]); y = TOPO; }
        paginas[paginas.length - 1].push({t: ln, st: st, y: y + st.alt * 0.8,
          justo: (parte[0] === 'texto' || parte[0] === 'frase') && k < linhas.length - 1});
        y += st.alt;
      });
      y += st.depois;
    });
    var logo = await carregarImagem('/assets/icone-192.png'), blobs = [];
    for (var n = 0; n < paginas.length; n++) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      fundoStory(ctx, W, H, logo);
      if (paginas.length > 1) { ctx.textAlign = 'right'; ctx.font = '600 34px ' + SANS; ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.fillText((n + 1) + '/' + paginas.length, W - 110, 212); ctx.textAlign = 'left'; }
      ctx.textBaseline = 'alphabetic'; ctx.fillStyle = OURO; ctx.font = '700 30px ' + SANS;
      ctx.fillText(dados.tag + (n > 0 ? ' (continuação)' : ''), M, 340);
      paginas[n].forEach(function (l) { ctx.font = l.st.fonte; ctx.fillStyle = l.st.cor; linhaJustificada(ctx, l.t, M, l.y, L, l.justo); });
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 36px ' + SANS; ctx.textAlign = 'center';
      ctx.fillText(n < paginas.length - 1 ? 'continua →' : 'desburocratizaia.com.br', W / 2, 1760);
      blobs.push(await new Promise(function (ok) { cv.toBlob(ok, 'image/png'); }));
    }
    return blobs;
  }

  window.dbiaCompartilharCompleto = async function (chave, botao) {
    var dados = textoCompleto(chave);
    if (!dados) return;
    var rotulo = botao ? botao.textContent : '';
    if (botao) { botao.disabled = true; botao.textContent = '⏳ Preparando…'; }
    try {
      var blobs = await imagensTextoCompleto(dados), base = 'desburocratizaia-' + chave.replace(/:/g, '-') + '-completo';
      var arquivos = blobs.map(function (b, n) { return new File([b], base + '-' + (n + 1) + '.png', {type: 'image/png'}); });
      var texto = dados.partes.map(function (p) { return p[1]; }).join('\n\n') + (dados.link ? '\n\nTexto oficial: ' + dados.link : '') + '\n\ndesburocratizaia.com.br';
      if (navigator.canShare && navigator.canShare({files: arquivos})) {
        await navigator.share({files: arquivos, title: 'DesburocratizaIA', text: texto});
      } else {  // computador: baixa as imagens
        arquivos.forEach(function (f) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
          document.body.appendChild(a); a.click(); a.remove();
        });
      }
    } catch (e) { /* a pessoa fechou o compartilhamento */ }
    if (botao) { botao.disabled = false; botao.textContent = rotulo; }
  };

  window.dbiaCompartilhar = async function (chave, botao) {
    var dados = dadosDaChave(chave);
    if (!dados) return;
    var rotulo = botao ? botao.textContent : '';
    if (botao) { botao.disabled = true; botao.textContent = '⏳ Preparando…'; }
    try {
      var blob = await imagemStory(dados);
      var arquivo = new File([blob], 'desburocratizaia-' + chave.replace(/:/g, '-') + '.png', {type: 'image/png'});
      if (navigator.canShare && navigator.canShare({files: [arquivo]})) {
        await navigator.share({files: [arquivo], title: 'DesburocratizaIA', text: 'desburocratizaia.com.br'});
      } else {  // computador: baixa a imagem
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = arquivo.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      }
    } catch (e) { /* a pessoa fechou o compartilhamento */ }
    if (botao) { botao.disabled = false; botao.textContent = rotulo; }
  };

  // ---------- Notificações ----------

  var suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function base64ParaBytes(b64) {
    var pad = '='.repeat((4 - b64.length % 4) % 4);
    var bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function inscricaoAtual() {
    if (!suporta) return null;
    var reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  }
  function dadosParaServidor(insc) {
    var ta = trilhaAtiva() || trilhaConcluida();
    return {
      inscricao: insc.toJSON(),
      lembretes: config(),
      fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Manaus',
      trilha: ta ? ta.t.id : null,
      trilha_feitos: ta ? ta.s.feitos.length : null,
      trilha_ultimo: ta ? (ta.s.feitos[ta.s.feitos.length - 1] || null) : null,
      trilha_extra: Math.max(0, trilhasAtivas().length - 1),
    };
  }
  async function chamar(metodo, url, corpo) {
    var r = await fetch(url, {method: metodo, headers: {'Content-Type': 'application/json'}, body: corpo ? JSON.stringify(corpo) : undefined});
    var j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var er = new Error(j.erro || ('erro ' + r.status)); er.refazer = !!j.refazer; er.status = j.status; throw er; }
    return j;
  }
  // perm: a promessa de Notification.requestPermission(), pedida no mesmo instante do toque
  // (o iPhone recusa em silêncio se houver qualquer espera antes do pedido).
  async function ativar(perm) {
    perm = await perm;
    if (perm !== 'granted') throw new Error('As notificações foram bloqueadas. No iPhone: Ajustes › Notificações › DesburocratizaIA › Permitir Notificações. No Android: toque no cadeado ao lado do endereço › Notificações › Permitir. Depois tente de novo.');
    await conectar();
  }

  // Liga este aparelho ao servidor. Se o endereço guardado já morreu (a Apple/Google invalidou),
  // joga fora e cria outro: reenviar o velho diria "pronto" sem nunca chegar nada.
  async function conectar(novo) {
    var reg = await navigator.serviceWorker.ready;
    var insc = await reg.pushManager.getSubscription();
    if (insc && novo) { await insc.unsubscribe(); insc = null; }
    if (!insc) {
      var chave = (await chamar('GET', '/api/push/inscrever')).chave;
      insc = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: base64ParaBytes(chave)});
    }
    try { await chamar('POST', '/api/push/inscrever', dadosParaServidor(insc)); }
    catch (e) { if (e.refazer && !novo) return conectar(true); throw e; }
    gravar('dbia_lembretes_ligado', true);
    avisoReligar(false);
    return insc;
  }

  // Notificação que confirma os horários; se o endereço estiver morto, refaz a ligação e tenta de novo.
  async function confirmarHorarios() {
    var enviar = async function () { return chamar('POST', '/api/push/teste', {inscricao: (await inscricaoAtual()).toJSON(), confirmar: true}); };
    try { await enviar(); }
    catch (e) { if (!e.status || e.status[0] !== 'removida') throw e; await conectar(true); await enviar(); }
  }

  // Aviso de que os lembretes pararam, com um botão que religa em um toque.
  function avisoReligar(mostrar) {
    [].forEach.call(document.querySelectorAll('.lb-religar'), function (x) { x.remove(); });
    if (!mostrar) return;
    var html = '<span>🔔 Seus lembretes pararam de chegar.</span><button class="btn-primary" data-lb-religar="1">Religar</button>' +
      '<button class="lb-religar-x" data-lb-religar-x="1" aria-label="Dispensar">×</button>';
    [[document.querySelector('#meu-dia .md-trilho'), ''], [null, ' fixo']].forEach(function (onde) {
      var d = document.createElement('div'); d.className = 'lb-religar' + onde[1]; d.innerHTML = html;
      if (onde[0]) onde[0].parentNode.insertBefore(d, onde[0]); else document.body.appendChild(d);
    });
  }

  async function desativar() {
    gravar('dbia_lembretes_ligado', false);
    avisoReligar(false);
    var insc = await inscricaoAtual();
    if (insc) {
      try { await chamar('DELETE', '/api/push/inscrever', {inscricao: insc.toJSON()}); } catch (e) {}
      await insc.unsubscribe();
    }
  }
  // Passo da trilha mudou ou a pessoa voltou ao site: atualiza o servidor (se o lembrete estiver ligado).
  async function sincronizar() {
    if (!suporta) return;
    var ligado = ler('dbia_lembretes_ligado', null);
    if (ligado === false) return;
    try {
      var insc = await inscricaoAtual();
      if (Notification.permission === 'granted' && (insc || ligado)) await conectar();
      // sem ligação, mas a pessoa já tinha ligado antes (ou a permissão foi retirada): avisa
      else if (ligado || (Notification.permission === 'granted' && ler('dbia_lembretes', null))) avisoReligar(true);
    } catch (e) { if (navigator.onLine !== false && !(e instanceof TypeError)) avisoReligar(true); }
  }
  document.addEventListener('dbia:trilhas', function () {
    sincronizar();
    if (!$('meu-dia').hidden) abrirMeuDia(modoAberto, true);  // marcou o passo pelo cartão
  });

  // ---------- Painel "Receber meu dia" ----------

  function resumoHorarios(cfg) {
    return TIPOS.filter(function (t) { return cfg[t.id].on && (t.id !== 'trilha' || trilhaAtiva()); })
      .map(function (t) { return t.icone + ' ' + t.nome.toLowerCase().replace('a lei a seu favor', 'lei') + ' às ' + cfg[t.id].hora; });
  }

  async function abrirPainel() {
    var cfg = config();
    var insc = await inscricaoAtual().catch(function () { return null; });
    var ligado = !!insc && Notification.permission === 'granted';
    var ta = trilhaAtiva(), est = estadoTrilhas();
    var aviso = '';
    if (!suporta && ios && !instalado) {
      aviso = '<p class="lb-aviso">No iPhone, as notificações só funcionam com o DesburocratizaIA <b>instalado na tela de início</b>: toque em <b>Compartilhar</b> ⬆️ e depois em <b>Adicionar à Tela de Início</b>. Abra pelo ícone e volte aqui.</p>';
    } else if (!suporta) {
      aviso = '<p class="lb-aviso">Este navegador não recebe notificações. No celular, use o Chrome (Android) ou instale o DesburocratizaIA na tela de início (iPhone).</p>';
    } else if (Notification.permission === 'denied') {
      aviso = '<p class="lb-aviso">As notificações estão bloqueadas para o DesburocratizaIA. No iPhone: Ajustes › Notificações › DesburocratizaIA › Permitir Notificações.</p>';
    }
    var resumo = resumoHorarios(cfg);
    $('lembrete-caixa').innerHTML =
      '<button class="tr-fechar" data-lb-fechar="1" aria-label="Fechar">×</button>' +
      '<img src="/assets/icone-192.png" alt="" width="52" height="52">' +
      '<h3>Receber meu dia</h3>' +
      '<p class="lb-sub">Até quatro lembretes por dia, cada um no horário que você escolher. Ligue só os que quiser.</p>' +
      aviso +
      TIPOS.map(function (t) {
        var extra = '';
        if (t.id === 'trilha') extra = '<label class="lb-campo">Trilha<select id="lb-tri">' +
          (ta ? '' : '<option value="">Escolha uma trilha para começar</option>') +
          C.trilhas.map(function (x) {
            var s = est[x.id], feitos = s ? s.feitos.length : 0;
            var rot = x.nome + (feitos >= 21 ? ' (concluída)' : s ? ' (dia ' + Math.min(feitos + 1, 21) + ')' : '');
            return '<option value="' + esc(x.id) + '"' + (ta && ta.t.id === x.id ? ' selected' : '') + '>' + esc(rot) + '</option>';
          }).join('') + '</select></label>';
        return '<div class="lb-bloco">' +
          '<label class="lb-liga"><input type="checkbox" id="lb-' + t.id + '-on"' + (cfg[t.id].on ? ' checked' : '') + '> <b>' + t.icone + ' ' + t.nome + '</b></label>' +
          '<p class="lb-expl">' + t.expl + '</p>' +
          '<label class="lb-campo">Horário<input type="time" id="lb-' + t.id + '-hora" value="' + esc(cfg[t.id].hora) + '"></label>' +
          extra + '</div>';
      }).join('') +
      '<p class="lb-estado" id="lb-estado">' + (ligado && resumo.length ? '🔔 Ligado: ' + esc(resumo.join(' · ')) + '.' : 'Lembretes desligados.') + '</p>' +
      '<div class="lb-botoes">' +
        (suporta ? '<button class="btn-primary" data-lb-salvar="1">' + (ligado ? 'Salvar' : '🔔 Ligar lembretes') + '</button>' : '') +
        (ligado ? '<button class="hj-btn" data-lb-teste="1">Enviar um teste agora</button><button class="hj-btn discreto" data-lb-desligar="1">Desligar tudo</button>' : '') +
      '</div>' +
      '<p class="lb-priv">Guardamos só os horários, o fuso, a trilha e o passo dela e o endereço de entrega do seu aparelho, sem nome nem e-mail. Desligar apaga tudo.</p>';
    $('lembrete').hidden = false;
  }

  function estado(msg, erro) {
    var el = $('lb-estado');
    if (el) { el.textContent = msg; el.classList.toggle('erro', !!erro); }
  }

  // ---------- Tela "Seu dia" (cartões para passar com o dedo) ----------

  // Cada cartão de conteúdo começa com <!--k:chave--> (chave do áudio gravado em conteudo/audios.js).
  function cartoesDoDia(modo) {
    var n = numeroDia(), d = hojeLocal(), cfg = config();
    var iLt = indice(C.leituras, n), iFer = indice(C.ferramentas, n), iLei = indice(C.leis, n);
    var lt = C.leituras[iLt], f = C.ferramentas[iFer], l = C.leis[iLei];
    var ta = trilhaAtiva(), conc = ta ? null : trilhaConcluida();
    // 'tudo' = o que a pessoa marcou no painel.
    var com = {};
    TIPOS.forEach(function (t) { com[t.id] = modo === t.id || (modo === 'tudo' && cfg[t.id].on); });
    if (com.trilha && modo === 'tudo' && !ta && !conc) com.trilha = false;
    if (modo === 'tudo' && !com.leitura && !com.ferramenta && !com.lei && !com.trilha) com.leitura = com.ferramenta = com.lei = true;

    var partes = [];
    if (com.leitura) partes.push('a leitura');
    if (com.ferramenta) partes.push('a ferramenta');
    if (com.lei) partes.push('a lei a seu favor');
    if (com.trilha) partes.push(ta ? 'o passo da sua trilha' : 'a escolha da sua próxima trilha');
    var titulo = {leitura: 'Sua leitura do dia', ferramenta: 'Ferramenta do dia', lei: 'A lei a seu favor', trilha: 'Sua trilha de hoje'}[modo] || 'Seu dia no DesburocratizaIA';
    var cards = ['<div class="md-capa"><img src="/assets/icone-192.png" alt="" width="64" height="64"><p class="md-data">' + d.getDate() + ' de ' + MESES[d.getMonth()] + '</p>' +
      '<h2>' + titulo + '</h2><p>' + maiuscula(lista(partes)) + ' de hoje.</p><p class="md-dica">Deslize →</p></div>'];

    if (com.leitura) cards.push('<!--k:lt:' + iLt + '--><div class="hj-tag">📖 Leitura do dia · ' + esc(lt.eixo) + '</div>' +
      '<h3 class="hj-tit">' + esc(lt.tema) + '</h3>' +
      '<div class="hj-autor">' + (lt.link ? '<a href="' + esc(lt.link) + '" target="_blank" rel="noopener">' + esc(lt.fonte) + '</a>' : esc(lt.fonte)) + '</div>' +
      '<p>' + esc(lt.ideia) + '</p>' +
      '<div class="hj-acao"><strong>Na prática, hoje</strong><p>' + esc(lt.pratica) + '</p></div>' +
      '<p class="hj-pergunta">' + esc(lt.pergunta) + '</p><p class="hj-frase">' + esc(lt.frase) + '</p>');
    if (com.ferramenta) cards.push('<!--k:fer:' + iFer + '--><div class="hj-tag">🛠️ Ferramenta do dia</div>' +
      '<h3 class="hj-tit">' + esc(f.nome) + '</h3><div class="hj-autor">' + esc(f.origem) + '</div>' +
      '<p class="hj-ideia">' + esc(f.em_uma_frase) + '</p>' +
      '<ol class="hj-passos">' + f.como_usar.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>' +
      '<p>' + esc(f.exemplo) + '</p>' +
      '<div class="hj-alerta"><strong>Cuidado para não engessar</strong><p>' + esc(f.armadilha) + '</p></div>');
    if (com.lei) cards.push('<!--k:lei:' + iLei + '--><div class="hj-tag">⚖️ A lei a seu favor</div>' +
      '<h3 class="hj-tit">' + esc(l.norma) + '</h3>' +
      '<a class="hj-ref" href="' + esc(l.link) + '" target="_blank" rel="noopener">' + esc(l.dispositivo) + ' <span>· ler no Planalto ↗</span></a>' +
      '<p class="hj-ideia">' + esc(l.o_que_diz) + '</p>' +
      '<div class="hj-acao"><strong>Como usar</strong><p>' + esc(l.como_usar) + '</p></div>' +
      '<div class="hj-alerta"><strong>Limite</strong><p>' + esc(l.limite) + '</p></div>');
    if (com.trilha && ta) trilhasAtivas().forEach(function (x) {
      var feitoHoje = x.s.feitos.indexOf(chaveData(d)) !== -1;
      var i = feitoHoje ? x.s.feitos.length - 1 : Math.min(x.s.feitos.length, 20), dia = x.t.dias[i];
      cards.push('<!--k:tri:' + x.t.id + ':' + i + '--><div class="hj-tag">🧭 Trilha · ' + esc(x.t.nome) + '</div><div class="tr-dia-num">Dia ' + (i + 1) + ' de 21</div>' +
        '<h3 class="hj-tit">' + esc(dia.titulo) + '</h3><p>' + esc(dia.acao) + '</p><p class="tr-pq"><strong>Por quê:</strong> ' + esc(dia.por_que) + '</p>' +
        (feitoHoje ? '<p class="tr-msg">✓ Você já fez o passo de hoje. O próximo libera amanhã.</p>'
          : '<button class="btn-primary" data-feito="' + esc(x.t.id) + '">✓ Fiz hoje</button>') +
        '<button class="hj-btn" data-md-trilha="' + esc(x.t.id) + '">Ver a trilha completa</button>' +
        '<button class="hj-btn" data-md-lista-trilhas="1">🔁 Incluir ou trocar trilha</button>');
    });
    else if (com.trilha && conc) cards.push(cartaoEscolherTrilha('🎉 Você concluiu ' + esc(conc.t.nome) + '!', '21 dias de prática: a melhoria virou hábito. Que tal a próxima?'));
    else if (com.trilha) cards.push(cartaoEscolherTrilha('🧭 Escolha sua trilha', 'Uma ação pequena por dia, durante 21 dias.'));

    // botão 🎧 Ouvir no topo de cada cartão de conteúdo (não na capa nem no encerramento)
    cards = cards.map(function (c) {
      var k = /^<!--k:([^>]+)-->/.exec(c);
      if (/^<div class="md-capa/.test(c)) return c;
      return '<div class="md-acoes"><button class="hj-btn md-ouvir" data-md-ouvir="' + (k ? esc(k[1]) : '1') + '">🎧 Ouvir</button>' +
        (k ? '<button class="hj-btn md-compartilhar" data-compartilhar-chave="' + esc(k[1]) + '">📤 Resumo</button>' +
          '<button class="hj-btn md-compartilhar" data-completo-chave="' + esc(k[1]) + '">📄 Texto completo</button>' : '') + '</div>' + c;
    });
    cards.push('<div class="md-capa"><h2>Uma exigência a menos já é um avanço</h2><p>Quer aplicar o que leu hoje a um processo do seu setor?</p>' +
      '<button class="btn-primary" data-md-chat="1">Perguntar ao DesburocratizaIA</button>' +
      '<button class="hj-btn" data-lb-abrir="1">🔔 Horários dos lembretes</button></div>');
    return cards;
  }

  var modoAberto = 'tudo';
  function abrirMeuDia(modo, manterPosicao) {
    if (manterPosicao !== true) pararTudo();
    pararFala();
    modoAberto = ['leitura', 'ferramenta', 'lei', 'trilha', 'trilhas'].indexOf(modo) !== -1 ? modo : 'tudo';
    var pos = manterPosicao === true ? cartaoAtual() : 0;
    var cards;
    if (modoAberto === 'trilhas') cards = [cartaoTrilhas()];
    else {
      cards = cartoesDoDia(modoAberto);
      // a capa ("Deslize →") só aparece na primeira vez; depois abre direto no conteúdo
      if (manterPosicao === true || ler('dbia_capa_vista', false)) cards.shift();
      gravar('dbia_capa_vista', true);
    }
    $('md-trilho').innerHTML = cards.map(function (c) { return '<section class="md-card">' + c + '</section>'; }).join('');
    $('md-pontos').innerHTML = cards.map(function (_, i) { return '<span' + (i === 0 ? ' class="ativo"' : '') + '></span>'; }).join('');
    $('meu-dia').hidden = false;
    document.body.classList.add('md-aberto');
    pos = Math.min(pos, cards.length - 1);
    $('md-trilho').style.scrollBehavior = 'auto';
    $('md-trilho').scrollLeft = pos * $('md-trilho').clientWidth;
    $('md-trilho').style.scrollBehavior = '';
    posicao(pos);
  }

  // Bolinhas e botões acompanham o cartão da vez (como os parabéns do Integra).
  function posicao(i) {
    var total = $('md-pontos').children.length;
    [].forEach.call($('md-pontos').children, function (p, k) { p.classList.toggle('ativo', k === i); });
    $('md-voltar').hidden = i === 0;
    $('md-proximo').textContent = i >= total - 1 ? 'Concluir' : 'Próximo';
  }
  function cartaoAtual() {  // no primeiro instante a janela ainda não tem largura
    var t = $('md-trilho'), w = t.clientWidth;
    return w ? Math.round(t.scrollLeft / w) : 0;
  }
  function fecharMeuDia() {
    pararTudo();
    pararFala();
    $('meu-dia').hidden = true;
    document.body.classList.remove('md-aberto');
    if (/^#meu-dia/.test(location.hash)) history.replaceState(null, '', location.pathname + '#hoje');
  }
  function irPara(delta) {
    var t = $('md-trilho');
    t.scrollBy({left: delta * t.clientWidth, behavior: 'smooth'});
  }

  // ---------- Eventos ----------

  document.addEventListener('click', async function (e) {
    var b = e.target.closest('button, [data-lb-abrir]');
    if (!b) return;
    if (b.dataset.lbAbrir) { e.preventDefault(); fecharMeuDia(); abrirPainel(); }
    else if (b.dataset.lbFechar) $('lembrete').hidden = true;
    else if (b.dataset.lbSalvar) {
      var cfg = {};
      TIPOS.forEach(function (t) { cfg[t.id] = {on: $('lb-' + t.id + '-on').checked, hora: $('lb-' + t.id + '-hora').value || t.padrao}; });
      var triEscolhida = $('lb-tri').value;
      if (!TIPOS.some(function (t) { return cfg[t.id].on; })) { estado('Ligue pelo menos um lembrete (ou toque em "Desligar tudo").', true); return; }
      if (cfg.trilha.on && !triEscolhida) { estado('Escolha a trilha que você quer fazer.', true); return; }
      // primeira coisa depois do toque: o iPhone recusa o pedido se houver espera antes
      var pedido = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
      gravar('dbia_lembretes', cfg);
      if (cfg.trilha.on && triEscolhida && (!trilhaAtiva() || trilhaAtiva().t.id !== triEscolhida)) escolherTrilha(triEscolhida);
      b.disabled = true; estado('Ligando…');
      try {
        await ativar(pedido);
        await confirmarHorarios();  // prova que chega: se falhar, a pessoa vê o erro em vez de "Pronto!"
        var teste = ' Enviamos uma notificação confirmando os horários.';
        estado('🔔 Pronto! Todos os dias: ' + lista(resumoHorarios(cfg)) + '.' + teste);
        // fecha o painel e já mostra o dia de hoje com o que foi escolhido
        setTimeout(function () { $('lembrete').hidden = true; abrirMeuDia('tudo'); }, 1800);
      }
      catch (er) { estado(er.message, true); }
      b.disabled = false;
    }
    else if (b.dataset.lbReligar) {
      var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
      b.disabled = true; b.textContent = 'Religando…';
      try { await ativar(perm); await confirmarHorarios(); avisoReligar(false); }
      catch (er) { fecharMeuDia(); await abrirPainel(); estado(er.message, true); avisoReligar(true); }
    }
    else if (b.dataset.lbReligarX) { gravar('dbia_lembretes_ligado', false); avisoReligar(false); }
    else if (b.dataset.lbTeste) {
      b.disabled = true; estado('Enviando…');
      try {
        await chamar('POST', '/api/push/teste', {inscricao: (await inscricaoAtual()).toJSON()});
        estado('Enviado. As notificações devem aparecer em alguns segundos.');
      } catch (er) { estado('Não consegui enviar: ' + er.message, true); }
      b.disabled = false;
    }
    else if (b.dataset.lbDesligar) { await desativar(); estado('Lembretes desligados. Seus dados de notificação foram apagados.'); setTimeout(abrirPainel, 1400); }
    else if (b.id === 'hj-meu-dia') abrirMeuDia('tudo');
    else if (b.dataset.mdFechar) fecharMeuDia();
    else if (b.dataset.mdAnt) irPara(-1);
    else if (b.dataset.mdProx) { if (cartaoAtual() >= $('md-pontos').children.length - 1) fecharMeuDia(); else irPara(1); }
    else if (b.dataset.mdChat) { fecharMeuDia(); if (typeof window.preencher === 'function') window.preencher(''); else location.hash = '#ferramenta'; }
    else if (b.dataset.mdOuvir) ouvirCartao(b);
    else if (b.dataset.compartilharChave) dbiaCompartilhar(b.dataset.compartilharChave, b);
    else if (b.dataset.completoChave) dbiaCompartilharCompleto(b.dataset.completoChave, b);
    else if (b.id === 'md-tudo') ouvirTudo();
    else if (b.id === 'hj-ouvir-tudo') { abrirMeuDia('tudo'); ouvirTudo(); }
    else if (b.dataset.mdListaTrilhas) abrirMeuDia('trilhas');
    else if (b.dataset.mdComecar) {
      escolherTrilha(b.dataset.mdComecar);
      var c2 = config(); c2.trilha.on = true; gravar('dbia_lembretes', c2);
    }
    else if (b.dataset.mdTrilha) {
      fecharMeuDia();
      var bt = document.querySelector('#tr-lista [data-trilha="' + b.dataset.mdTrilha + '"]');
      if (bt) { bt.click(); $('trilhas').scrollIntoView({behavior: 'smooth'}); }
    }
  });

  document.addEventListener('keydown', function (e) {
    if ($('meu-dia').hidden) return;
    if (e.key === 'Escape') fecharMeuDia();
    if (e.key === 'ArrowRight') irPara(1);
    if (e.key === 'ArrowLeft') irPara(-1);
  });

  // Bilhete do service worker: '/__abrir' (tocou na notificação; vale 3 min, uma vez só).
  function lerBilhete() {
    if (!('caches' in window)) return Promise.resolve(null);
    return caches.open('dbia-bilhetes').then(function (c) {
      return c.match('/__abrir').then(function (r) {
        if (!r) return null;
        return r.json().then(function (j) {
          return c.delete('/__abrir').then(function () { return j && Date.now() - j.em < 180000 ? j.modo : null; });
        });
      });
    }).catch(function () { return null; });
  }

  function iniciar() {
    $('md-trilho').addEventListener('scroll', function () { posicao(cartaoAtual()); }, {passive: true});
    $('meu-dia').addEventListener('click', function (e) { if (e.target === this) fecharMeuDia(); });
    // #meu-dia-leitura, -ferramenta, -lei e -trilha vêm de cada notificação; #meu-dia abre tudo.
    function modoDoEndereco(h) { var m = /^#meu-dia(?:-(leitura|ferramenta|lei|trilha))?$/.exec(h || ''); return m ? (m[1] || 'tudo') : null; }
    var modo = modoDoEndereco(location.hash);
    // o endereço da notificação vale uma vez: sem isso, o iPhone reabre o app nele da próxima vez
    if (modo) history.replaceState(null, '', location.pathname);
    // Notificação tocada: abre a seção dela. Pelo ícone do app: abre tudo o que foi marcado.
    // Pelo site no navegador: nada abre sozinho.
    lerBilhete().then(function (doBilhete) {
      if (doBilhete || modo) abrirMeuDia(doBilhete || modo);
      else if (instalado) abrirMeuDia('tudo');
    });
    // de volta ao app: bilhete da notificação, ou os marcados se ficou mais de 30 min fora
    var saiuEm = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { saiuEm = Date.now(); return; }
      lerBilhete().then(function (m) {
        if (m) abrirMeuDia(m);
        else if (instalado && saiuEm && Date.now() - saiuEm > 30 * 60000 && $('meu-dia').hidden) abrirMeuDia('tudo');
      });
    });
    window.addEventListener('hashchange', function () { var m = modoDoEndereco(location.hash); if (m) abrirMeuDia(m); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data && e.data.abrir) abrirMeuDia(e.data.abrir);
    });
    sincronizar();  // mantém o servidor em dia com o fuso e a trilha a cada visita
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
