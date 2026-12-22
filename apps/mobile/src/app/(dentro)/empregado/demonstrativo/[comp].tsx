import { useLocalSearchParams } from 'expo-router';
import { compartilharHtml } from '../../../../arquivos';
import { htmlDemonstrativo, Linhas } from '../../../../demonstrativo';
import { useAcao, useDados } from '../../../../dados';
import { mesNome, reais } from '../../../../formato';
import { useEmpresa } from '../../../../sessao';
import { Aviso, Bloco, Botao, Conteudo, Dado, Pilha, Tela, Txt } from '../../../../ui';

export default function Demonstrativo() {
  const { comp, id } = useLocalSearchParams<{ comp: string; id?: string }>(), { base, empresa } = useEmpresa(), d = useDados(`${base}/trabalhista/folhas/${comp}`), { ocupado, agir } = useAcao();
  return (
    <Tela titulo="Demonstrativo de pagamento" sub={mesNome(comp)} aoAtualizar={d.recarregar}>
      <Conteudo d={d}>{(f) => <>{f.status === 'rascunho' && <Aviso>Prévia. Os valores podem mudar até a folha ser confirmada.</Aviso>}
        {f.itens.filter((i: any) => !id || i.empregadoId === id).map((i: any) => <Pilha key={i.empregadoId} v={18}><Pilha v={2}><Txt t="secao">{i.nome}</Txt><Txt t="menor">{i.cargo}</Txt></Pilha><Linhas linhas={i.resultado.linhas} />
          <Bloco><Dado nome="Total recebido" valor={reais(i.resultado.bruto)} /><Dado nome="Total descontado" valor={reais(i.resultado.descontos)} /><Dado nome="Valor líquido" valor={reais(i.resultado.liquido)} forte /></Bloco>
          {i.origem === 'mensal' && <><Bloco><Txt t="forte">Bases de cálculo</Txt><Dado nome="Base do INSS" valor={reais(i.resultado.baseInss)} /><Dado nome="Base do FGTS" valor={reais(i.resultado.baseFgts)} /><Dado nome="Custo total da empresa" valor={reais(i.resultado.custoEmpresa)} /></Bloco>
            <Botao icone="share-outline" ocupado={ocupado} aoTocar={() => agir(() => compartilharHtml(`Demonstrativo ${comp}`, htmlDemonstrativo(empresa, comp, i, f.status)))}>Baixar ou compartilhar</Botao></>}
          <Txt t="menor">Fontes: {i.resultado.fontes.join('; ')}.</Txt></Pilha>)}</>}</Conteudo>
    </Tela>
  );
}
