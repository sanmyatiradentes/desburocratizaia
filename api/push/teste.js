// Envia agora, para o próprio aparelho: com {confirmar: true}, uma única notificação dizendo os horários
// (ao ligar os lembretes); sem ela, os lembretes que estão ligados (botão "Enviar um teste agora").
const { TIPOS, banco, agoraLocal, mensagem, enviar, lerCorpo } = require('../_lib/push');

const ROTULO = { leitura: '📖 leitura', ferramenta: '🛠️ ferramenta', lei: '⚖️ lei', trilha: '🧭 trilha' };

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const corpo = lerCorpo(req);
  const endpoint = (corpo.inscricao || {}).endpoint;
  const db = await banco();
  const insc = (await db.execute({ sql: 'SELECT * FROM inscricoes WHERE endpoint = ?', args: [endpoint || ''] })).rows[0];
  if (!insc) return res.status(404).json({ erro: 'Ligue os lembretes antes de testar.' });
  const data = agoraLocal(insc.fuso).data;
  const ligados = Object.entries(TIPOS).filter(([tipo, t]) => Number(insc[t.on] ?? 1) && (tipo !== 'trilha' || insc.trilha));
  if (corpo.confirmar) {
    const h = ligados.map(([tipo, t]) => `${ROTULO[tipo]} ${insc[t.hora]}`);
    const st = await enviar(insc, { title: '🔔 Lembretes do DesburocratizaIA ligados', tag: 'dbia-confirmacao',
      body: (h.length ? h.join(' · ') : 'Nenhum lembrete ligado.') + '\nO conteúdo chega todo dia nesses horários.', url: '/?app=1' });
    return res.status(st === 'ok' ? 200 : 502).json({ status: [st] });
  }
  const status = [];
  for (const [tipo] of ligados) {
    const m = mensagem(tipo, insc, data);
    if (m) status.push(await enviar(insc, m));
  }
  return res.status(status.every(s => s === 'ok') ? 200 : 502).json({ status });
};
