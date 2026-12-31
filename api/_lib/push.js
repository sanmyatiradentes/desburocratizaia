// DesburocratizaIA — lembretes diários: banco (Turso), conteúdo do dia e envio (Web Push).
// Quatro lembretes independentes, cada um no seu horário: 📖 leitura, 🛠️ ferramenta, ⚖️ lei e 🧭 trilha.
const { createClient } = require('@libsql/client');
const webpush = require('web-push');
const C = require('../base.json');

// Os quatro tipos: coluna do horário, se está ligado e o último envio.
const TIPOS = {
  leitura: { hora: 'lt_hora', on: 'lt_on', ultimo: 'ultimo_lt', padrao: '07:00' },
  ferramenta: { hora: 'fer_hora', on: 'fer_on', ultimo: 'ultimo_fer', padrao: '10:00' },
  lei: { hora: 'lei_hora', on: 'lei_on', ultimo: 'ultimo_lei', padrao: '14:00' },
  trilha: { hora: 'tri_hora', on: 'tri_on', ultimo: 'ultimo_tri', padrao: '08:00' },
};

let db;
async function banco() {
  if (db) return db;
  db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  await db.execute(`CREATE TABLE IF NOT EXISTS inscricoes (
    endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, fuso TEXT NOT NULL,
    lt_hora TEXT, lt_on INTEGER DEFAULT 1, ultimo_lt TEXT,
    fer_hora TEXT, fer_on INTEGER DEFAULT 1, ultimo_fer TEXT,
    lei_hora TEXT, lei_on INTEGER DEFAULT 1, ultimo_lei TEXT,
    tri_hora TEXT, tri_on INTEGER DEFAULT 1, ultimo_tri TEXT,
    trilha TEXT, trilha_feitos INTEGER, trilha_ultimo TEXT, trilha_extra INTEGER DEFAULT 0, trilha_parabens TEXT,
    criado TEXT, atualizado TEXT)`);
  // Endereços que a Apple/Google invalidou: se o aparelho reenviar um deles, o app cria outro.
  await db.execute('CREATE TABLE IF NOT EXISTS mortas (endpoint TEXT PRIMARY KEY, motivo TEXT, em TEXT)');
  return db;
}

webpush.setVapidDetails('mailto:sanmyatiradentes@gmail.com', process.env.VAPID_PUBLIC_KEY || '', process.env.VAPID_PRIVATE_KEY || '');

// Data e hora locais da pessoa, no fuso que o aparelho informou.
function agoraLocal(fuso) {
  let tz = fuso;
  try { new Intl.DateTimeFormat('pt-BR', { timeZone: tz }); } catch (e) { tz = 'America/Manaus'; }
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

// Mesmo índice do site (js/hoje.js): dias desde 1/1/2026, na data local.
function numeroDia(data) {
  const [a, m, d] = data.split('-').map(Number);
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(2026, 0, 1)) / 86400000);
}
const item = (lista, n) => lista[((n % lista.length) + lista.length) % lista.length];

function mensagem(tipo, insc, data) {
  const n = numeroDia(data);
  if (tipo === 'leitura') {
    const l = item(C.leituras, n);
    return { title: '📖 Sua leitura do dia', body: `${l.tema}\n${l.eixo} · cinco minutos para simplificar hoje`,
      url: '/?app=1#meu-dia-leitura', tag: 'dbia-lt-' + data };
  }
  if (tipo === 'ferramenta') {
    const f = item(C.ferramentas, n);
    return { title: `🛠️ Ferramenta do dia: ${f.nome}`, body: f.em_uma_frase,
      url: '/?app=1#meu-dia-ferramenta', tag: 'dbia-fer-' + data };
  }
  if (tipo === 'lei') {
    const l = item(C.leis, n);
    return { title: '⚖️ A lei a seu favor', body: `${l.norma}\n${l.dispositivo}`,
      url: '/?app=1#meu-dia-lei', tag: 'dbia-lei-' + data };
  }
  return mensagemTrilha(insc, data);
}

// 🧭 Só se há trilha em andamento e o passo de hoje ainda não foi feito.
// Trilha concluída: uma única notificação de parabéns convidando para a próxima.
function mensagemTrilha(insc, data) {
  const t = insc.trilha && C.trilhas.find(x => x.id === insc.trilha);
  const feitos = Number(insc.trilha_feitos || 0);
  if (!t || insc.trilha_ultimo === data) return null;
  if (feitos >= 21) {
    if (insc.trilha_parabens === t.id) return null;
    return { title: `🎉 Você concluiu ${t.nome}!`, body: '21 dias de prática. Toque para escolher sua próxima trilha.',
      url: '/?app=1#meu-dia-trilha', tag: 'dbia-tri-' + data, parabens: true };
  }
  const extra = Number(insc.trilha_extra || 0);
  return { title: `🧭 Dia ${feitos + 1} de 21 · ${t.nome}`,
    body: `${t.dias[feitos]}\n` + (extra ? `E mais ${extra} ${extra === 1 ? 'trilha' : 'trilhas'} em andamento.` : 'Um passo pequeno, hoje.'),
    url: '/?app=1#meu-dia-trilha', tag: 'dbia-tri-' + data };
}

async function enviar(insc, msg) {
  try {
    await webpush.sendNotification({ endpoint: insc.endpoint, keys: { p256dh: insc.p256dh, auth: insc.auth } },
      JSON.stringify(msg), { TTL: 6 * 3600, urgency: 'normal' });
    return 'ok';
  } catch (e) {
    // 404/410: o aparelho cancelou ou desinstalou — a inscrição sai sozinha.
    if (e.statusCode === 404 || e.statusCode === 410) {
      const b = await banco();
      await b.execute({ sql: "INSERT OR REPLACE INTO mortas (endpoint, motivo, em) VALUES (?, ?, datetime('now'))", args: [insc.endpoint, String(e.statusCode)] });
      await b.execute({ sql: 'DELETE FROM inscricoes WHERE endpoint = ?', args: [insc.endpoint] });
      console.log('[push] inscrição removida: o serviço respondeu', e.statusCode);
      return 'removida';
    }
    return 'erro ' + (e.statusCode || e.message);
  }
}

function lerCorpo(req) {
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  return b;
}

module.exports = { TIPOS, banco, agoraLocal, mensagem, enviar, lerCorpo };
