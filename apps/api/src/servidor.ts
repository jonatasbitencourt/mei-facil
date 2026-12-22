import nodemailer from 'nodemailer';
import { abrirBanco } from './db.ts';
import { criarApp } from './app.ts';
import { consultarCnpj } from './cnpj.ts';
import { config, producao } from './config.ts';
import { integra } from './integra.ts';
import { aguardarSincronias, sincronizarTodas } from './sincronizacao.ts';
import { rodarLembretes } from './tarefas.ts';

const db = await abrirBanco();
const smtp = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;
const app = await criarApp({ integra, consultarCnpj, db, agora: () => new Date(), enviarEmail: async (para, assunto, texto) => {
  if (smtp) await smtp.sendMail({ from: config.emailRemetente, to: para, subject: assunto, text: texto });
  else console.log(`\n[E-mail de desenvolvimento, não enviado] ${assunto}\n${texto}\n`);
} }, { log: true });
await app.listen({ port: config.porta, host: producao ? '0.0.0.0' : (process.env.HOST ?? '127.0.0.1') });

// Primeiro os dados da Receita, depois os avisos, para avisar com o que há de mais novo.
const lembretes = () => sincronizarTodas({ db, agora: () => new Date(), integra }).then(() => rodarLembretes(db, new Date())).catch((e) => app.log.error(e));
void lembretes();
setInterval(lembretes, 6 * 3_600_000).unref();
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { await app.close(); await aguardarSincronias(); await db.fechar(); process.exit(0); });
