import { hojeBrasil } from '@meifacil/regras';
import { type Banco, carregarTabelas } from './db.ts';
import { calendario, gerarNotificacoes } from './obrigacoes.ts';

/** Gera avisos para todas as empresas e envia push. Pode rodar mais de uma vez por dia sem duplicar. */
export async function rodarLembretes(db: Banco, agora: Date, enviar: typeof fetch = fetch) {
  const hoje = hojeBrasil(agora), t = await carregarTabelas(db);
  for (const e of await db.q('SELECT e.*, u.lembretes FROM empresas e JOIN usuarios u ON u.id=e.usuario_id')) {
    try { await gerarNotificacoes(db, { id: e.usuario_id, lembretes: e.lembretes }, e, await calendario({ db, hoje, t, empresa: e }), hoje); }
    catch (x) { console.error('Lembretes falharam para uma empresa:', (x as Error).message); }
  }
  // Marca antes de enviar: melhor perder um push do que repetir. O aviso continua dentro do app.
  const fila = await db.q(`UPDATE notificacoes n SET push_em=now() FROM usuarios u WHERE u.id=n.usuario_id AND u.push_ativo AND n.push_em IS NULL AND n.lida_em IS NULL AND n.criado_em > now() - interval '2 days'
    AND EXISTS (SELECT 1 FROM push_tokens p WHERE p.usuario_id=n.usuario_id) RETURNING n.usuario_id, n.rota, n.cor`);
  const tokens = await db.q('SELECT token, usuario_id FROM push_tokens');
  // O push não leva valores nem nomes: ele aparece na tela bloqueada.
  const msgs = fila.flatMap((n) => tokens.filter((k) => k.usuario_id === n.usuario_id).map((k) => ({ to: k.token, title: 'MEI Fácil', body: n.cor === 'vermelho' ? 'Você tem uma obrigação vencida. Toque para ver.' : 'Um prazo está chegando. Toque para ver.', data: { rota: n.rota } })));
  for (let i = 0; i < msgs.length; i += 100) {
    const lote = msgs.slice(i, i + 100);
    try {
      const r = await enviar('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lote) });
      const j = (await r.json()) as { data?: { details?: { error?: string } }[] };
      for (const [k, x] of (j.data ?? []).entries()) if (x.details?.error === 'DeviceNotRegistered') await db.q('DELETE FROM push_tokens WHERE token=$1', [lote[k].to]);
    } catch (x) { console.error('Push falhou:', (x as Error).message); }
  }
  return { avisos: fila.length, push: msgs.length };
}
