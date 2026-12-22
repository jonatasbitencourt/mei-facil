import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../../api';
import { abrirPortal } from '../../../../arquivos';
import { useAcao, useDados } from '../../../../dados';
import { dataBr, maiuscula, mascaras, mesNome, reais } from '../../../../formato';
import { situacaoDas } from '../../../../rotulos';
import { useEmpresa } from '../../../../sessao';
import { cor } from '../../../../tema';
import { avisar, Aviso, Botao, Conteudo, Etiqueta, Icone, Item, Lista, Pilha, Tela, Txt } from '../../../../ui';

export default function Das() {
  const r = useRouter(), { base } = useEmpresa(), d = useDados<any[]>(`${base}/simei/das`), { ocupado, agir } = useAcao();
  const [sel, setSel] = useState<string[] | null>(null), [ano, setAno] = useState<string | null>(null), [roteiro, setRoteiro] = useState<any>(null);
  const emitir = async () => {
    const x = await agir(() => api(`${base}/simei/das/emitir`, 'POST', { competencias: [...sel!].sort() }));
    if (x?.modo === 'portal') setRoteiro(x);
    else if (x) { avisar('Guias geradas. Abra o mês para baixar ou compartilhar.', 'verde'); setSel(null); await d.recarregar(); }
  };
  if (roteiro) return (
    <Tela titulo="Gerar guia no PGMEI" sub={roteiro.competencias.map(mesNome).join(', ')} rodape={<Botao icone="open-outline" aoTocar={async () => { await Clipboard.setStringAsync(roteiro.cnpj); avisar('CNPJ copiado.', 'verde'); await abrirPortal(roteiro.link); }}>Copiar CNPJ e abrir PGMEI</Botao>}>
      <Txt>A guia é emitida no site oficial da Receita, sem senha. O app copia o CNPJ {mascaras.cnpj(roteiro.cnpj)} para você colar lá.</Txt>
      <Lista itens={roteiro.passos} />
      <Pilha v={0}>{roteiro.competencias.map((c: string, k: number) => <Item key={c} titulo={`Guardar guia de ${mesNome(c)}`} icone="folder-open-outline" aoTocar={() => r.push(`/simei/das/${c}`)} ultimo={k === roteiro.competencias.length - 1} />)}</Pilha>
      <Botao tipo="texto" aoTocar={() => { setRoteiro(null); setSel(null); }}>Voltar para a lista</Botao>
    </Tela>);
  return (
    <Tela titulo="DAS mensal" sub={sel ? 'Toque nos meses que você quer gerar' : undefined} aoAtualizar={d.recarregar}
      rodape={d.dados?.length ? sel ? <><Botao ocupado={ocupado} desligado={!sel.length} aoTocar={emitir}>{sel.length ? `Gerar ${sel.length} guia${sel.length > 1 ? 's' : ''}` : 'Escolha os meses'}</Botao><Botao tipo="texto" aoTocar={() => setSel(null)}>Cancelar</Botao></> : <Botao icone="receipt-outline" aoTocar={() => setSel([])}>Gerar guias</Botao> : undefined}>
      <Conteudo d={d} vazio={{ quando: (l) => !l.length, icone: 'receipt-outline', titulo: 'Nenhum DAS ainda', texto: 'O primeiro DAS vence no mês seguinte ao da abertura do MEI.' }}>{(l) => {
        const anos = [...new Set(l.map((x) => x.competencia.slice(0, 4)))].sort().reverse(), a = ano ?? anos[0], abertos = l.filter((x) => x.situacao === 'vencido');
        return <>
          {abertos.length > 0 && !sel && <Aviso c="vermelho" titulo={`${abertos.length} DAS em aberto`}><Txt t="menor" c={cor.tinta} style={{ fontSize: 16 }}>{reais(abertos.reduce((s, x) => s + (x.valor ?? 0), 0))} sem multa e juros. O valor atualizado sai na guia.</Txt><Botao tipo="texto" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} aoTocar={() => setSel(abertos.map((x) => x.competencia))}>Selecionar todos</Botao></Aviso>}
          {anos.length > 1 && <Pilha v={0} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{anos.map((x) => <Botao key={x} tipo={x === a ? 'cheio' : 'claro'} style={{ minHeight: 44 }} aoTocar={() => setAno(x)}>{x}</Botao>)}</Pilha>}
          <Pilha v={0}>{l.filter((x) => x.competencia.startsWith(a)).map((x, k, arr) => <Item key={x.competencia} titulo={maiuscula(mesNome(x.competencia).split(' de ')[0])} sub={`${reais(x.valorGuia ?? x.valor)}, vence ${dataBr(x.vencimento)}`}
            selecionado={sel ? sel.includes(x.competencia) : undefined} direita={sel ? <Icone nome={sel.includes(x.competencia) ? 'checkbox' : 'square-outline'} tinta={cor.marca} tam={26} /> : undefined} abaixo={<Etiqueta c={x.cor}>{situacaoDas(x)}</Etiqueta>}
            aoTocar={() => (sel ? setSel(sel.includes(x.competencia) ? sel.filter((y) => y !== x.competencia) : [...sel, x.competencia].slice(-24)) : r.push(`/simei/das/${x.competencia}`))} ultimo={k === arr.length - 1} />)}</Pilha>
        </>; }}</Conteudo>
    </Tela>
  );
}
