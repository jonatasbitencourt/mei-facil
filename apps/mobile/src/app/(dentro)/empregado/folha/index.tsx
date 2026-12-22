import { useRouter } from 'expo-router';
import { useDados } from '../../../../dados';
import { hoje, maiuscula, mesNome, reais, somarMes } from '../../../../formato';
import { FOLHA } from '../../../../rotulos';
import { useEmpresa } from '../../../../sessao';
import { Conteudo, Etiqueta, Item, Pilha, Tela, Txt } from '../../../../ui';

export default function Folhas() {
  const r = useRouter(), { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/folhas`), emp = useDados<any[]>(`${base}/trabalhista/empregados`), m = hoje().slice(0, 7);
  return (
    <Tela titulo="Folha de pagamento" aoAtualizar={d.recarregar}>
      <Txt>Escolha o mês para conferir horas extras, faltas e descontos, e depois fechar no eSocial.</Txt>
      <Conteudo d={d}>{(l) => <Conteudo d={emp} vazio={{ quando: (x) => !x.length, icone: 'people-outline', titulo: 'Nenhum empregado', texto: 'Cadastre o empregado para calcular a folha.' }}>{(es) => {
        const ini = es.map((e) => e.admissao.slice(0, 7)).sort()[0], meses = Array.from({ length: 12 }, (_, i) => somarMes(m, -i)).filter((c) => c >= ini), mensal = l.filter((f) => f.tipo === 'mensal'), todas = [...new Set([...meses, ...mensal.map((f) => f.competencia)])].sort().reverse();
        if (!todas.length) return <Txt>A primeira folha aparece no mês da admissão.</Txt>;
        return <Pilha v={0}>{todas.map((c, k) => { const f = mensal.find((x) => x.competencia === c); return <Item key={c} titulo={maiuscula(mesNome(c))} sub={f ? `Líquido de ${reais(f.liquido)}` : null} abaixo={<Etiqueta c={!f || f.status === 'rascunho' ? 'neutro' : f.status === 'encerrada' ? 'verde' : 'amarelo'}>{f ? FOLHA[f.status] : c === m ? 'Não iniciada' : 'Sem registro no app'}</Etiqueta>} aoTocar={() => r.push(`/empregado/folha/${c}`)} ultimo={k === todas.length - 1} />; })}</Pilha>;
      }}</Conteudo>}</Conteudo>
    </Tela>
  );
}
