// Chamado a cada 5 minutos pelo Cron da Vercel (vercel.json, com o CRON_SECRET): envia a quem chegou no horário
// escolhido e ainda não recebeu hoje. Os quatro lembretes são independentes, cada um no seu horário
// (atrasos do relógio não fazem ninguém perder o dia).
const { TIPOS, banco, agoraLocal, mensagem, enviar } = require('../_lib/push');

module.exports = async function handler(req, res) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.authorization !== `Bearer ${segredo}`) return res.status(401).json({ erro: 'Não autorizado.' });
  const db = await banco();
  const todas = (await db.execute('SELECT * FROM inscricoes')).rows;
  const resumo = { total: todas.length, leitura: 0, ferramenta: 0, lei: 0, trilha: 0, removidas: 0, erros: 0 };
  const tarefas = [];
  for (const i of todas) {
    const a = agoraLocal(i.fuso);
    for (const [tipo, t] of Object.entries(TIPOS)) {
      if (!Number(i[t.on] ?? 1) || !i[t.hora] || i[t.ultimo] === a.data || a.hora < i[t.hora]) continue;
      const msg = mensagem(tipo, i, a.data);
      if (msg) tarefas.push({ i, data: a.data, tipo, msg, col: t.ultimo });
    }
  }
  const removidas = new Set();
  for (let k = 0; k < tarefas.length; k += 50) {
    await Promise.all(tarefas.slice(k, k + 50).map(async t => {
      if (removidas.has(t.i.endpoint)) return;
      const st = await enviar(t.i, t.msg);
      if (st === 'ok') {
        resumo[t.tipo]++;
        await db.execute({ sql: `UPDATE inscricoes SET ${t.col} = ? WHERE endpoint = ?`, args: [t.data, t.i.endpoint] });
        if (t.msg.parabens) await db.execute({ sql: 'UPDATE inscricoes SET trilha_parabens = trilha WHERE endpoint = ?', args: [t.i.endpoint] });
      } else if (st === 'removida') { removidas.add(t.i.endpoint); resumo.removidas++; }
      else resumo.erros++;
    }));
  }
  return res.status(200).json(resumo);
};
