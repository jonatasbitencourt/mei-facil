import { useState } from 'react';
import { api } from '../../../api';
import { useAcao, useDados } from '../../../dados';
import { dataBr, hoje, reais } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, CampoData, Conteudo, Dado, Tela, Txt } from '../../../ui';

export default function Decimo() {
  const { base } = useEmpresa(), ano = hoje().slice(0, 4), url = `${base}/trabalhista/decimo/${ano}`, d = useDados(url), { ocupado, agir } = useAcao(), [form, setForm] = useState<'primeira' | 'segunda' | null>(null), [data, setData] = useState(hoje());
  const parcela = (x: any, p: 'primeira' | 'segunda', nome: string, prazo: string, pago: string | null) => <Bloco><Txt t="secao">{nome}</Txt><Dado nome="Pagar até" valor={dataBr(prazo)} />{x.itens.map((i: any) => <Dado key={i.empregadoId} nome={i.nome} valor={reais(p === 'primeira' ? i.resultado.primeiraParcela : i.resultado.segundaParcela)} forte />)}
    {pago ? <Txt t="menor">Pagamento informado em {dataBr(pago)}.</Txt> : form === p ? <><CampoData rotulo="Data do pagamento" valor={data} aoMudar={setData} /><Botao ocupado={ocupado} desligado={!data} aoTocar={async () => { if (await agir(() => api(`${url}/pagamento`, 'POST', { parcela: p, data }), 'Pagamento informado.')) { setForm(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setForm(null)}>Cancelar</Botao></> : <Botao tipo="claro" desligado={p === 'segunda' && !x.primeiraPagaEm} aoTocar={() => setForm(p)}>Informar pagamento</Botao>}</Bloco>;
  return (
    <Tela titulo="13º salário" sub={`Ano de ${ano}`} aoAtualizar={d.recarregar}>
      <Conteudo d={d} vazio={{ quando: (x) => !x.itens.length, icone: 'gift-outline', titulo: 'Nada a pagar', texto: 'Não há empregado ativo com direito ao 13º neste ano.' }}>{(x) => <>
        {parcela(x, 'primeira', '1ª parcela', x.prazoPrimeira, x.primeiraPagaEm)}{parcela(x, 'segunda', '2ª parcela', x.vencimento, x.segundaPagaEm)}
        {x.itens.map((i: any) => <Bloco key={i.empregadoId}><Txt t="forte">{i.nome}: {i.resultado.avos}/12 do salário</Txt><Dado nome="13º integral" valor={reais(i.resultado.integral)} /><Dado nome="INSS" valor={reais(i.resultado.inss)} />{i.resultado.irrf > 0 && <Dado nome="Imposto de renda" valor={reais(i.resultado.irrf)} />}</Bloco>)}
        <Aviso c="amarelo">{x.aviso}</Aviso><Txt>A folha do 13º é separada da folha de dezembro no eSocial. Feche a folha anual lá e gere a guia, que aparece na tela da DAE.</Txt></>}</Conteudo>
    </Tela>
  );
}
