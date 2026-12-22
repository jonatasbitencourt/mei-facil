import { useDados } from '../../dados';
import { dataBr } from '../../formato';
import { useSessao } from '../../sessao';
import { Aviso, Bloco, Conteudo, Etiqueta, Tela, Txt } from '../../ui';

export default function Plano() {
  const { eu } = useSessao(), d = useDados('/planos'), a = eu.assinatura;
  return (
    <Tela titulo="Plano">
      <Conteudo d={d}>{(x) => <>
        {!x.cobrancaAtiva && <Aviso c="verde" titulo="Tudo liberado">Nesta versão não há cobrança. Se isso mudar, você será avisado antes e nada será cobrado sem o seu aceite.</Aviso>}
        {x.cobrancaAtiva && a.teste_ate && <Aviso>{`Seu período de teste vai até ${dataBr(a.teste_ate)}.`}</Aviso>}
        {x.planos.map((p: any) => <Bloco key={p.id}><Txt t="secao">{p.nome}</Txt><Txt>{p.descricao}</Txt>{a.plano === p.id && <Etiqueta c="neutro">Seu plano atual</Etiqueta>}</Bloco>)}
        <Txt>Mesmo se cancelar, você continua vendo e baixando tudo o que já gerou.</Txt></>}</Conteudo>
    </Tela>
  );
}
