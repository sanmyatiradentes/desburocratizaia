// GET: chave pública. POST: cria/atualiza a inscrição (horário e liga/desliga de cada lembrete, trilha). DELETE: cancela.
const { TIPOS, banco, agoraLocal, lerCorpo } = require('../_lib/push');

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

module.exports = async function handler(req, res) {
  if (req.method === 'GET') return res.status(200).json({ chave: process.env.VAPID_PUBLIC_KEY || '' });
  const b = lerCorpo(req);
  const s = b.inscricao || {};
  const endpoint = typeof s.endpoint === 'string' ? s.endpoint : '';
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) return res.status(400).json({ erro: 'Inscrição inválida.' });
  const db = await banco();

  if (req.method === 'DELETE') {
    await db.execute({ sql: 'DELETE FROM inscricoes WHERE endpoint = ?', args: [endpoint] });
    console.log('[push] a pessoa desligou os lembretes');
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

  const keys = s.keys || {};
  const curto = (v, max) => (typeof v === 'string' && v.length <= max ? v : null);
  if (!curto(keys.p256dh, 200) || !curto(keys.auth, 100)) return res.status(400).json({ erro: 'Inscrição inválida.' });
  const fuso = typeof b.fuso === 'string' && b.fuso.length < 60 ? b.fuso : 'America/Manaus';
  const lembretes = b.lembretes || {};

  // Endereço que já morreu: gravar de novo não adianta, o aparelho precisa criar outro.
  const morta = await db.execute({ sql: 'SELECT 1 FROM mortas WHERE endpoint = ?', args: [endpoint] });
  if (morta.rows[0]) return res.status(410).json({ erro: 'A ligação deste aparelho venceu.', refazer: true });

  // Se o horário de hoje já passou (inscrição nova ou horário trocado), o primeiro envio é amanhã.
  const agora = agoraLocal(fuso);
  const ant = (await db.execute({ sql: 'SELECT * FROM inscricoes WHERE endpoint = ?', args: [endpoint] })).rows[0];
  const cols = [], vals = [];
  for (const [tipo, t] of Object.entries(TIPOS)) {
    const l = lembretes[tipo] || {};
    const hora = HORA.test(l.hora) ? l.hora : t.padrao;
    let ultimo = ant ? ant[t.ultimo] : null;
    if ((!ant || ant[t.hora] !== hora) && agora.hora >= hora) ultimo = agora.data;
    cols.push(t.hora, t.on, t.ultimo);
    vals.push(hora, l.on === false ? 0 : 1, ultimo);
  }
  const feitos = Number.isInteger(b.trilha_feitos) && b.trilha_feitos >= 0 && b.trilha_feitos <= 21 ? b.trilha_feitos : null;
  const extra = Number.isInteger(b.trilha_extra) && b.trilha_extra >= 0 && b.trilha_extra <= 10 ? b.trilha_extra : 0;
  cols.push('trilha', 'trilha_feitos', 'trilha_ultimo', 'trilha_extra');
  vals.push(curto(b.trilha, 60), feitos, curto(b.trilha_ultimo, 10), extra);

  await db.execute({
    sql: `INSERT INTO inscricoes (endpoint, p256dh, auth, fuso, ${cols.join(', ')}, criado, atualizado)
          VALUES (?, ?, ?, ?, ${cols.map(() => '?').join(', ')}, datetime('now'), datetime('now'))
          ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, fuso = excluded.fuso,
            ${cols.map(c => `${c} = excluded.${c}`).join(', ')}, atualizado = datetime('now')`,
    args: [endpoint, keys.p256dh, keys.auth, fuso, ...vals],
  });
  return res.status(200).json({ ok: true });
};
