import { useLocalSearchParams, useRouter } from 'expo-router';
import { abrirPortal } from '../../../arquivos';
import { useDados } from '../../../dados';
import { dataBr, diasAte, mascaras, reais } from '../../../formato';
import { RegistroEvento } from '../../../Registro';
import { useEmpresa } from '../../../sessao';
import { avisar, Aviso, Bloco, Botao, Conteudo, Dado, Lista, Tela, Txt } from '../../../ui';

const CT: Record<string, string> = { indeterminado: 'Prazo indeterminado', experiencia: 'Experiência', determinado: 'Prazo determinado' };
export default function Admissao() {
  const { id } = useLocalSearchParams<{ id: string }>(), r = useRouter(), { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/empregados`), links = useDados('/links');
  return (
    <Tela titulo="Admissão no eSocial" aoAtualizar={d.recarregar}>
      <Conteudo d={d}>{(l) => { const e = l.find((x) => x.id === id); if (!e) return <Txt>Empregado não encontrado.</Txt>; const ok = e.admissaoStatus === 'registrado'; return <>
        {ok ? <Aviso c="verde" titulo="Admissão registrada">Você informou o registro no eSocial.</Aviso> : <Aviso c={diasAte(e.prazoAdmissao) < 0 ? 'vermelho' : 'amarelo'} titulo={`Prazo: ${dataBr(e.prazoAdmissao)}`}>O registro deve ser feito até o dia anterior ao início do trabalho. Os dados estão prontos, mas nada foi enviado ao governo.</Aviso>}
        <Bloco><Txt t="secao">Dados para copiar no portal</Txt><Dado nome="Nome" valor={e.nome} /><Dado nome="CPF" valor={mascaras.cpf(e.cpf)} /><Dado nome="Nascimento" valor={dataBr(e.nascimento)} /><Dado nome="Admissão" valor={dataBr(e.admissao)} /><Dado nome="Cargo" valor={e.cargo} /><Dado nome="CBO" valor={mascaras.cbo(e.cbo)} /><Dado nome="Salário" valor={reais(e.salario)} /><Dado nome="Jornada" valor={`${e.jornadaSemanal} h semanais`} /><Dado nome="Horário" valor={e.horario} /><Dado nome="Contrato" valor={CT[e.tipoContrato]} />{e.fimContrato ? <Dado nome="Fim do contrato" valor={dataBr(e.fimContrato)} /> : null}</Bloco>
        {!ok && <><Txt t="secao">Passo a passo</Txt><Lista itens={['Abra o eSocial e entre com sua conta gov.br (prata ou ouro).', 'Confira se está no módulo Simplificado Pessoa Jurídica (MEI).', 'Toque em "Empregados" e depois em "Admitir/Cadastrar".', 'Informe CPF e nascimento e siga as telas com os dados acima.', 'Conclua, baixe o contrato e guarde o recibo.']} />
          {links.dados && <Botao icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Abrir eSocial</Botao>}
          <RegistroEvento id={e.eventoAdmissaoId} aoConcluir={() => { avisar('Admissão concluída.', 'verde'); r.replace('/equipe'); }} /></>}
      </>; }}</Conteudo>
    </Tela>
  );
}
