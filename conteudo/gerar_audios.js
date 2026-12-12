// Grava o áudio de cada cartão com uma voz Chirp 3 HD (Google Cloud Text-to-Speech) e sobe para o
// Vercel Blob (desburocratizaia-audios). Gera conteudo/audios.js, lido pelo app no "🎧 Ouvir".
//
//   node conteudo/gerar_audios.js            (precisa de: gcloud logado e BLOB_READ_WRITE_TOKEN no .env.local)
//   LIMITE=3 node conteudo/gerar_audios.js   (só 3 cartões, para testar)
//
// Cada áudio leva o nome do resumo (hash) do texto: rodar de novo só grava o que mudou ou faltou.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execSync } = require('child_process');
const { put, list } = require('@vercel/blob');

for (const l of fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split('\n')) {
  const m = /^([A-Z_]+)="?([^"]*)"?$/.exec(l.trim()); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const PROJETO = 'executeia-motor-sanmya';
const NOME_VOZ = process.env.VOZ || 'Orus', VOZ = 'pt-BR-Chirp3-HD-' + NOME_VOZ;
const src = fs.readFileSync(path.join(__dirname, 'diario.js'), 'utf8');
const C = JSON.parse(src.slice(src.indexOf('=') + 1).trim().replace(/;$/, ''));

// ---------- texto como a voz deve ler ----------
function romano(r) {
  const v = { I: 1, V: 5, X: 10, L: 50 }; let t = 0;
  for (let i = 0; i < r.length; i++) { const a = v[r[i]], b = v[r[i + 1]] || 0; t += a < b ? -a : a; }
  return t;
}
function falado(t) {
  return String(t)
    .replace(/[📖🛠️⚖️🧭↗→✓]/gu, ' ')
    .replace(/CF\/88/g, 'Constituição de 1988')
    .replace(/\b(\d{1,2}\.\d{3}|\d{1,4})\/(\d{4})\b/g, '$1, de $2')                    // Lei 13.726/2018
    .replace(/\barts\.\s*/gi, 'artigos ').replace(/\bart\.\s*/gi, 'artigo ')
    .replace(/§§\s*/g, 'parágrafos ').replace(/§\s*/g, 'parágrafo ')
    .replace(/\bp\.\s?ú\./gi, 'parágrafo único')
    .replace(/\bnº\s*/gi, 'número ')
    // incisos em romanos logo depois do artigo: "artigo 3º, I e II" → "artigo 3º, incisos 1 e 2"
    .replace(/(artigos? \d+º?(?:-[A-Z])?(?:, caput)?(?:, parágrafo único)?),\s*((?:[IVXL]+(?:,\s*|\s+e\s+|\s+a\s+))*[IVXL]+)\b/g,
      (_, art, lista) => `${art}, ${/,|\se\s|\sa\s/.test(lista) ? 'incisos' : 'inciso'} ${lista.replace(/[IVXL]+/g, romano)}`)
    // "inciso XII" → "inciso 12"; "parágrafo 3º, I" → "parágrafo 3º, inciso 1"
    .replace(/\b(incisos?) ([IVXL]+)\b/g, (_, p, r) => `${p} ${romano(r)}`)
    .replace(/(parágrafo \d+º?),\s*([IVXL]+)\b/g, (_, p, r) => `${p}, inciso ${romano(r)}`)
    .replace(/\s—\s/g, ', ').replace(/\s–\s/g, ', ')
    .replace(/\s+/g, ' ').trim();
}

// ---------- um texto por cartão (mesmas chaves que js/notificacoes.js usa) ----------
const cartoes = [];
C.leituras.forEach((l, i) => cartoes.push(['lt:' + i,
  `${l.tema}. ${l.fonte}. ${l.ideia} Na prática, hoje. ${l.pratica} Para pensar. ${l.pergunta} ${l.frase}`]));
C.ferramentas.forEach((f, i) => cartoes.push(['fer:' + i,
  `Ferramenta do dia. ${f.nome}. ${f.em_uma_frase} Como usar. ${f.como_usar.map((p, k) => `Passo ${k + 1}. ${p}`).join(' ')} ${f.exemplo} Cuidado para não engessar. ${f.armadilha}`]));
C.leis.forEach((l, i) => cartoes.push(['lei:' + i,
  `A lei a seu favor. ${l.norma}, ${l.dispositivo}. ${l.o_que_diz} Como usar. ${l.como_usar} Limite. ${l.limite}`]));
C.trilhas.forEach(t => t.dias.forEach((d, k) => cartoes.push([`tri:${t.id}:${k}`,
  `${t.nome}. Dia ${k + 1} de 21. ${d.titulo}. ${d.acao} Por quê: ${d.por_que}`])));

const hash = t => crypto.createHash('sha1').update(VOZ + '|' + t).digest('hex').slice(0, 16);
let token = '', tokenEm = 0;
function gtoken() {
  // a autorização vence em 1 h: renova a cada 20 min
  if (Date.now() - tokenEm > 20 * 60000) { token = execSync('gcloud auth print-access-token').toString().trim(); tokenEm = Date.now(); }
  return token;
}
async function sintetizar(texto) {
  for (let tentativa = 1; ; tentativa++) {
    const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST', headers: { Authorization: 'Bearer ' + gtoken(), 'x-goog-user-project': PROJETO, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text: texto }, voice: { languageCode: 'pt-BR', name: VOZ },
        audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000 } }),
    });
    if (r.ok) return Buffer.from((await r.json()).audioContent, 'base64');
    const erro = await r.text();
    if (r.status === 401) tokenEm = 0;  // autorização vencida: pega outra e tenta de novo
    if (tentativa >= 5 || ![401, 429, 500, 502, 503, 504].includes(r.status)) throw new Error(`TTS ${r.status}: ${erro.slice(0, 200)}`);
    await new Promise(ok => setTimeout(ok, 3000 * tentativa));
  }
}

(async () => {
  if (process.env.MOSTRAR) { for (const [k, t] of cartoes.filter(c => c[0].startsWith(process.env.MOSTRAR))) console.log(k, '→', falado(t), '\n'); return; }
  // o que já está no Blob
  const noBlob = new Map(); let cursor;
  do { const r = await list({ prefix: 'audios/', cursor, limit: 1000 }); r.blobs.forEach(b => noBlob.set(path.basename(b.pathname, '.mp3'), b.url)); cursor = r.cursor; } while (cursor);
  // primeiro o conteúdo de hoje e dos próximos dias (mesmo índice do app: dias desde 1/1/2026)
  const agora = new Date();
  const hoje = Math.round((Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()) - Date.UTC(2026, 0, 1)) / 86400000);
  const tamanho = { lt: C.leituras.length, fer: C.ferramentas.length, lei: C.leis.length };
  function distancia(chave) {
    const p = chave.split(':'), i = Number(p[p.length - 1]);
    if (p[0] === 'tri') return i * 3;  // primeiros dias das trilhas antes
    const n = tamanho[p[0]];
    return ((i - hoje) % n + n) % n;
  }
  const faltam = cartoes.filter(([, t]) => !noBlob.has(hash(falado(t))))
    .sort((a, b) => distancia(a[0]) - distancia(b[0]))
    .slice(0, Number(process.env.LIMITE) || Infinity);
  const caracteres = faltam.reduce((s, [, t]) => s + falado(t).length, 0);
  console.log(`${cartoes.length} cartões · ${noBlob.size} áudios já no Blob · faltam ${faltam.length} (${caracteres.toLocaleString('pt-BR')} caracteres) · voz ${NOME_VOZ}`);
  let feitos = 0, erros = 0, base = '';
  function salvarManifesto() {
    const manifesto = {};
    for (const [chave, bruto] of cartoes) {
      const url = noBlob.get(hash(falado(bruto)));
      if (!url) continue;
      if (!base) base = url.slice(0, url.lastIndexOf('/') + 1);
      manifesto[chave] = path.basename(url, '.mp3');
    }
    fs.writeFileSync(path.join(__dirname, 'audios.js'),
      `// Gerado por conteudo/gerar_audios.js — áudio (voz ${NOME_VOZ}) de cada cartão no Vercel Blob\n` +
      'window.DBIA_AUDIOS = ' + JSON.stringify({ base, voz: NOME_VOZ, a: manifesto }) + ';\n');
    return Object.keys(manifesto).length;
  }
  const fila = faltam.slice();
  async function trabalhador() {
    while (fila.length) {
      const [chave, bruto] = fila.shift(), texto = falado(bruto), h = hash(texto);
      try {
        const audio = await sintetizar(texto);
        const b = await put(`audios/${h}.mp3`, audio, { access: 'public', contentType: 'audio/mpeg', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 31536000 });
        noBlob.set(h, b.url);
        if (++feitos % 25 === 0) console.log(`  ${feitos}/${faltam.length}`);
        if (feitos % 50 === 0) salvarManifesto();
      } catch (e) { erros++; console.log('  erro', chave, e.message); }
    }
  }
  await Promise.all(Array.from({ length: Number(process.env.PARALELO) || 12 }, trabalhador));  // gravações simultâneas
  const total = salvarManifesto();
  console.log(`pronto: ${feitos} gravados agora, ${erros} erros, ${total} cartões com áudio`);
})();
