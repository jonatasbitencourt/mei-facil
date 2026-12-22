import { randomUUID } from 'node:crypto';
import type { Consulta } from './db.ts';
import { cifrarBytes, sha256 } from './seguranca.ts';
import { ErroApi } from './erros.ts';

/** `oficial`: emitido por portal do governo. Só esses confirmam uma obrigação. */
export const TIPOS_DOCUMENTO = {
  guia_das: { nome: 'Guia DAS', oficial: true }, extrato_pgmei: { nome: 'Extrato do PGMEI', oficial: true }, recibo_dasn: { nome: 'Recibo da DASN-SIMEI', oficial: true },
  situacao_fiscal: { nome: 'Relatório de situação fiscal', oficial: true }, ccmei: { nome: 'CCMEI', oficial: true }, guia_dae: { nome: 'Guia DAE', oficial: true }, recibo_esocial: { nome: 'Recibo do eSocial', oficial: true },
  comprovante_pagamento: { nome: 'Comprovante do banco', oficial: false }, documento_empregado: { nome: 'Documento do empregado', oficial: false }, outro: { nome: 'Outro documento', oficial: false },
} as const;
export type TipoDocumento = keyof typeof TIPOS_DOCUMENTO;

function mimeReal(b: Buffer): string | null {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  return null;
}
export async function salvarDocumento(db: Consulta, empresaId: string, tipo: TipoDocumento, nome: string, conteudo: Buffer) {
  if (conteudo.length > 5_000_000) throw new ErroApi(413, 'arquivo_grande', 'Arquivo muito grande. O limite é 5 MB.');
  const mime = mimeReal(conteudo);
  if (!mime) throw new ErroApi(415, 'formato_invalido', 'Envie um arquivo PDF, PNG ou JPG.');
  const id = randomUUID();
  await db.q('INSERT INTO documentos (id, empresa_id, tipo, nome, mime, tamanho, sha256, conteudo, oficial) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [id, empresaId, tipo, nome.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 120), mime, conteudo.length, sha256(conteudo), cifrarBytes(conteudo, `documento:${id}`), TIPOS_DOCUMENTO[tipo].oficial]);
  return id;
}
