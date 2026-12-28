// Chamado todo dia pelo agendador da Vercel para o projeto gratuito do Supabase não ser pausado por inatividade.
// Só atualiza a data de um único registro (tabela batimento); não lê nem altera dados de ninguém.
const SB = 'https://ixfjhqqwelidzzpmcwuu.supabase.co';
const CHAVE = 'sb_publishable_mChK6UHZ3Es-zgxVo0m_QA_HwxZdLRY'; // chave pública
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let ultimo;
    for (let i = 0; i < 3; i++) {
      const r = await fetch(SB + '/rest/v1/rpc/registrar_batimento', { method: 'POST', headers: { apikey: CHAVE, 'Content-Type': 'application/json' }, body: '{}' });
      if (!r.ok) throw new Error('Supabase respondeu ' + r.status);
      ultimo = await r.json();
    }
    res.status(200).json({ ok: true, ultimo });
  } catch (e) {
    console.error(e);
    res.status(502).json({ ok: false });
  }
};
