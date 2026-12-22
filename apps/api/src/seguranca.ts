import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';

// Chaves separadas por finalidade, derivadas da chave mestra.
const derivar = (uso: string) => Buffer.from(hkdfSync('sha256', config.chave, 'meifacil', uso, 32));
const chaveCifra = derivar('dados'), chaveIndice = derivar('indice');

/** AES-256-GCM. O contexto (ex.: "empregado:<id>") impede reaproveitar o texto cifrado em outro registro. */
export function cifrarBytes(claro: Buffer, contexto: string): Buffer {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chaveCifra, iv);
  c.setAAD(Buffer.from(contexto));
  const corpo = Buffer.concat([c.update(claro), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]);
}
export function decifrarBytes(b: Buffer, contexto: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', chaveCifra, b.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(contexto));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
export const cifrar = (v: unknown, contexto: string) => cifrarBytes(Buffer.from(JSON.stringify(v)), contexto).toString('base64');
export const decifrar = <T>(s: string, contexto: string): T => JSON.parse(decifrarBytes(Buffer.from(s, 'base64'), contexto).toString());
/** Índice cego: permite buscar CPF/CNPJ sem guardá-los em claro. */
export const indice = (v: string) => createHmac('sha256', chaveIndice).update(v).digest('hex');
export const sha256 = (v: string | Buffer) => createHash('sha256').update(v).digest('hex');
export const novoToken = () => randomBytes(32).toString('base64url');

const N = 2 ** 15, OPC = { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 };
const derivarSenha = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, erro) =>
  scrypt(senha.normalize('NFKC'), sal, 64, OPC, (e, k) => (e ? erro(e) : ok(k))));
export async function gerarHashSenha(senha: string) {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString('base64')}$${(await derivarSenha(senha, sal)).toString('base64')}`;
}
export async function conferirSenha(senha: string, hash: string) {
  const [, sal, esperado] = hash.split('$'), b = Buffer.from(esperado, 'base64');
  return timingSafeEqual(await derivarSenha(senha, Buffer.from(sal, 'base64')), b);
}
export const igualSeguro = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
