import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Platform, Share } from 'react-native';
import { api } from './api';
import { avisar } from './ui';

const web = Platform.OS === 'web';
/** Abre o seletor e envia o arquivo. Devolve o id do documento, ou null se a pessoa desistir. */
export async function anexar(base: string, tipo: string): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/png', 'image/jpeg'], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > 5_000_000) throw new Error('Arquivo muito grande. O limite é 5 MB.');
  let base64: string;
  if (web) {
    const blob = a.file ?? (await (await fetch(a.uri)).blob());
    base64 = await new Promise<string>((ok, erro) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1]); l.onerror = () => erro(new Error('Não foi possível ler o arquivo.')); l.readAsDataURL(blob); });
  } else { const f = new File(a.uri); base64 = await f.base64(); f.delete(); }
  return (await api<{ id: string }>(`${base}/documentos`, 'POST', { tipo, nome: a.name, base64 })).id;
}
const nomeSeguro = (n: string) => n.replace(/[^\w.-]+/g, '_');
async function entregar(nome: string, mime: string, conteudo: string, codificacao: 'base64' | 'utf8') {
  if (web) {
    const partes = codificacao === 'base64' ? [Uint8Array.from(atob(conteudo), (c) => c.charCodeAt(0))] : [conteudo];
    const url = URL.createObjectURL(new Blob(partes, { type: mime })), l = document.createElement('a');
    l.href = url; l.download = nome; l.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const f = new File(Paths.cache, nomeSeguro(nome));
  f.create({ overwrite: true });
  await f.write(conteudo, { encoding: codificacao });
  try { await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: nome }); } finally { if (f.exists) f.delete(); }
}
/** No celular abre a folha do sistema (salvar, imprimir, WhatsApp). Na web baixa o arquivo. */
export async function abrirDocumento(base: string, id: string) { const d = await api(`${base}/documentos/${id}`); await entregar(d.nome, d.mime, d.base64, 'base64'); }
export const salvarTexto = (nome: string, texto: string, mime = 'text/plain') => entregar(nome, mime, texto, 'utf8');
export async function compartilharTexto(texto: string) {
  if (web) { await navigator.clipboard.writeText(texto); avisar('Texto copiado.', 'verde'); } else await Share.share({ message: texto });
}
/** Portais oficiais abrem no navegador do sistema: o app não enxerga o que é digitado lá. */
export const abrirPortal = (link: string | { url: string }) => WebBrowser.openBrowserAsync(typeof link === 'string' ? link : link.url);
/** Demonstrativo e recibos: PDF no celular; na web, página pronta para imprimir. */
export async function compartilharHtml(nome: string, html: string) {
  if (web) return entregar(`${nome}.html`, 'text/html', html, 'utf8');
  const { uri } = await Print.printToFileAsync({ html });
  try { await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: nome }); } finally { const f = new File(uri); if (f.exists) f.delete(); }
}
