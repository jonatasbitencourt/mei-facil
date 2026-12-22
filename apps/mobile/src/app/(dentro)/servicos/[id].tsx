import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { abrirPortal, anexar } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { useEmpresa } from '../../../sessao';
import { avisar, Aviso, Bloco, Botao, Conteudo, Lista, Tela, Txt } from '../../../ui';
import type { Servico } from './index';

export default function DetalheServico() {
  const { id } = useLocalSearchParams<{ id: string }>(), r = useRouter(), { base, empresa } = useEmpresa(), d = useDados<Servico[]>(`${base}/servicos`), { ocupado, agir } = useAcao(), s = d.dados?.find((x) => x.id === id);
  if (!s) return <Tela titulo="Serviço"><Conteudo d={d}>{() => <Txt>Serviço não encontrado.</Txt>}</Conteudo></Tela>;
  const abrir = async () => { await Clipboard.setStringAsync(empresa.cnpj); avisar('CNPJ copiado.', 'verde'); await abrirPortal(s.url); };
  return (
    <Tela titulo={s.nome} sub={s.portal === 'esocial' ? 'eSocial Simplificado' : 'Receita Federal'}>
      <Txt>{s.desc}</Txt>
      {s.rota && <Bloco><Txt t="secao">No app</Txt><Txt>Aqui você prepara, calcula ou acompanha este assunto.</Txt><Botao icone="arrow-forward" aoTocar={() => r.push(s.rota as never)}>Abrir no app</Botao></Bloco>}
      <Bloco><Txt t="secao">No portal oficial</Txt>
        <Lista itens={[s.login ? 'Entre com sua conta gov.br, prata ou ouro.' : 'Não precisa de login. O CNPJ já vai copiado.', ...(s.caminho ? [`Siga o caminho: ${s.caminho}.`] : s.login ? ['Se o site perguntar, escolha acessar como a sua empresa.'] : []), s.guardar ? 'Baixe o documento e guarde aqui.' : 'Quando terminar, feche o site para voltar ao app.']} />
        <Botao tipo={s.rota ? 'claro' : 'cheio'} icone="open-outline" ocupado={ocupado} aoTocar={() => agir(abrir)}>Abrir no portal</Botao>
        {s.guardar && <Botao tipo="texto" icone="attach" ocupado={ocupado} aoTocar={() => agir(async () => { if (await anexar(base, s.guardar!)) avisar('Documento guardado.', 'verde'); })}>Guardar documento baixado</Botao>}</Bloco>
      <Aviso>O que você faz no portal vale oficialmente. O app não recebe o resultado sozinho.</Aviso>
    </Tela>
  );
}
