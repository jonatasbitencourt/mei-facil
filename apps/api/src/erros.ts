import { z } from 'zod';
import { pt } from 'zod/locales';

/** Mensagens padrão de validação em português, para nunca aparecer texto em inglês na tela. */
z.config(pt());
export class ErroApi extends Error {
  status: number; codigo: string; detalhes?: unknown;
  constructor(status: number, codigo: string, mensagem: string, detalhes?: unknown) {
    super(mensagem); this.status = status; this.codigo = codigo; this.detalhes = detalhes;
  }
}
export function ler<T extends z.ZodType>(esquema: T, dados: unknown): z.infer<T> {
  const r = esquema.safeParse(dados ?? {});
  if (r.success) return r.data;
  const detalhes = r.error.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message }));
  throw new ErroApi(400, 'dados_invalidos', detalhes[0]?.mensagem ?? 'Confira os dados informados.', detalhes);
}
export const naoEncontrado = (oque: string) => new ErroApi(404, 'nao_encontrado', `${oque} não encontrado.`);
