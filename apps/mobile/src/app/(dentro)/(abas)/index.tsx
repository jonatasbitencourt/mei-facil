import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDados } from '../../../dados';
import { dataBr, emQuantosDias, maiuscula, mesNome, reais } from '../../../formato';
import { DASN, FOLHA } from '../../../rotulos';
import { SemEmail } from '../../../SemEmail';
import { useEmpresa, useSessao } from '../../../sessao';
import { CartaoSincronia, useSincronia } from '../../../Sincronia';
import { cor, fonte, type Situacao } from '../../../tema';
import { Aviso, Botao, Conteudo, Etiqueta, FaixaTeste, Guia, Icone, Item, Linha, Pilha, Txt } from '../../../ui';

const FRASE: Record<string, string> = { verde: 'Tudo em ordem por aqui', amarelo: 'Tem prazo chegando', vermelho: 'Há algo para resolver' };
const SIT: Record<string, string> = { regular: 'Regular', pendente: 'Com pendência', nao_verificada: 'Consultar' };

function Quadro({ nome, valor, c, aoTocar, sub }: { nome: string; valor: string; c: Situacao; aoTocar: () => void; sub?: string }) {
  return <Pressable onPress={aoTocar} accessibilityRole="button" style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', backgroundColor: cor.papel, borderRadius: 14, padding: 14, gap: 7, opacity: pressed ? 0.7 : 1 })}><Txt t="menor">{nome}</Txt><Etiqueta c={c}>{valor}</Etiqueta>{sub ? <Txt t="menor">{sub}</Txt> : null}</Pressable>;
}
export default function Painel() {
  const r = useRouter(), m = useSafeAreaInsets(), { eu } = useSessao(), { empresa, base } = useEmpresa(), d = useDados(`${base}/painel`), [puxando, setPuxando] = useState(false), s = useSincronia(() => void d.recarregar()), auto = Boolean(s.dados?.autorizada);
  const ir = (x: string) => () => r.push(x as never);
  return (
    <ScrollView style={{ backgroundColor: cor.fundo }} refreshControl={<RefreshControl refreshing={puxando} tintColor={cor.branco} onRefresh={async () => { setPuxando(true); await d.recarregar(); setPuxando(false); }} />}>
      {empresa.demo && <View style={{ paddingTop: m.top, backgroundColor: cor.tinta }}><FaixaTeste /></View>}
      <View style={{ backgroundColor: cor.marca, paddingTop: empresa.demo ? 14 : m.top + 14, paddingHorizontal: 20, paddingBottom: 22 }}>
        <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', gap: 16 }}>
          <Linha style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><Pressable onPress={ir('/empresas')} accessibilityRole="button" accessibilityLabel={`${empresa.fantasia || empresa.nome}. Trocar de CNPJ`} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt t="menor" c={cor.lilas} style={{ flexShrink: 1 }}>{empresa.fantasia || empresa.nome}</Txt><Icone nome="swap-horizontal" tinta={cor.lilas} tam={18} /></Pressable><Txt t="titulo" c={cor.branco}>{!d.dados ? 'Carregando' : d.dados.semaforo === 'verde' && d.dados.dasNaoVerificados && !auto ? 'Falta conferir seus DAS' : FRASE[d.dados.semaforo]}</Txt></View>
            <Pressable onPress={ir('/notificacoes')} accessibilityRole="button" accessibilityLabel={`Notificações, ${d.dados?.naoLidas ?? 0} não lidas`} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Icone nome="notifications" tinta={cor.branco} tam={27} />{d.dados?.naoLidas ? <View style={{ position: 'absolute', top: 4, right: 2, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: cor.branco, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Txt t="menor" c={cor.marcaEscura} style={{ fontSize: 12, lineHeight: 16, fontFamily: fonte.forte }}>{String(Math.min(99, d.dados.naoLidas))}</Txt></View> : null}
            </Pressable>
          </Linha>
          {d.dados?.proximoDas && <Guia nome="DAS" recorte={cor.marca} competencia={maiuscula(mesNome(d.dados.proximoDas.competencia))} valor={reais(d.dados.proximoDas.valor)} vencimento={dataBr(d.dados.proximoDas.vencimento)} c={d.dados.proximoDas.cor} estado={maiuscula(emQuantosDias(d.dados.proximoDas.vencimento))} obs={d.dados.proximoDas.motivoSemValor}><Botao aoTocar={ir(`/simei/das/${d.dados.proximoDas.competencia}`)}>Ver guia</Botao></Guia>}
        </View>
      </View>
      <View style={{ padding: 20, paddingBottom: 36, width: '100%', maxWidth: 760, alignSelf: 'center', gap: 24 }}>
        <CartaoSincronia s={s} />
        <Conteudo d={d}>{(p) => <>
          {p.pendenciaReceita && <Aviso c="vermelho" titulo="A Receita aponta pendências"><Botao tipo="texto" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} aoTocar={ir('/simei/pendencias')}>Ver pendências</Botao></Aviso>}
          {p.vencidos.length > 0 && <Pilha v={4}><Txt t="secao">Resolva primeiro</Txt>{p.vencidos.slice(0, 5).map((i: any, k: number) => <Item key={i.id} titulo={i.titulo} sub={maiuscula(emQuantosDias(i.data))} direita={<Icone nome="alert-circle" tinta="#A61B12" />} aoTocar={ir(i.rota)} ultimo={k === Math.min(5, p.vencidos.length) - 1} />)}{p.vencidos.length > 5 && <Botao tipo="texto" aoTocar={ir('/calendario')}>{`Ver mais ${p.vencidos.length - 5} no calendário`}</Botao>}</Pilha>}
          {p.dasNaoVerificados > 0 && !auto && <Aviso titulo={`${p.dasNaoVerificados} DAS ainda não conferidos`}><Txt t="menor" style={{ fontSize: 16, lineHeight: 23 }}>Não sabemos se foram pagos. Confira no PGMEI e registre aqui.</Txt><Botao tipo="texto" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} aoTocar={ir('/simei/pendencias')}>Conferir agora</Botao></Aviso>}
          <Pilha><Txt t="secao">Situação da empresa</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Quadro nome="CNPJ" valor={SIT[p.cnpj.situacao]} c={p.cnpj.cor} aoTocar={ir('/simei/cadastro')} />
            <Quadro nome="SIMEI" valor={SIT[p.simei.situacao]} c={p.simei.cor} aoTocar={ir('/simei/cadastro')} />
            <Quadro nome="DAS pendentes" valor={p.dasPendentes.quantidade ? `${p.dasPendentes.quantidade} em aberto` : 'Nenhum conhecido'} c={p.dasPendentes.quantidade ? 'vermelho' : p.dasNaoVerificados ? 'neutro' : 'verde'} sub={p.dasPendentes.quantidade ? `${reais(p.dasPendentes.valor)} sem acréscimos` : undefined} aoTocar={ir('/simei/pendencias')} />
            {p.dasn && <Quadro nome={`Declaração de ${p.dasn.ano}`} valor={DASN[p.dasn.situacao]} c={p.dasn.cor} aoTocar={ir('/simei/dasn')} />}
          </View></Pilha>
          {p.trabalhista && <Pilha><Txt t="secao">Empregado</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Quadro nome={`Folha de ${mesNome(p.trabalhista.competencia)}`} valor={FOLHA[p.trabalhista.folha]} c={p.trabalhista.folhaCor} aoTocar={ir(`/empregado/folha/${p.trabalhista.competencia}`)} />
            <Quadro nome="Próximo DAE" valor={p.trabalhista.dae ? maiuscula(emQuantosDias(p.trabalhista.dae.data)) : 'Nenhum'} c={p.trabalhista.dae?.cor ?? 'verde'} aoTocar={ir('/empregado/dae')} />
            <Quadro nome="Férias" valor={p.trabalhista.ferias ? dataBr(p.trabalhista.ferias.data) : 'Sem prazo'} sub={p.trabalhista.ferias?.titulo} c={p.trabalhista.ferias?.cor ?? 'verde'} aoTocar={ir('/empregado/ferias')} />
            <Quadro nome="Eventos no eSocial" valor={p.trabalhista.eventos ? `${p.trabalhista.eventos} a registrar` : 'Em dia'} c={p.trabalhista.eventos ? 'amarelo' : 'verde'} aoTocar={ir('/empregado/eventos')} />
          </View></Pilha>}
          <Pressable onPress={ir('/simei/receitas')} accessibilityRole="button"><Pilha v={9}><Linha style={{ justifyContent: 'space-between' }}><Txt t="secao">Receita do ano</Txt><Txt t="forte">{Math.round(p.receita.percentual * 100)}% do limite</Txt></Linha>
            <View style={{ height: 12, borderRadius: 6, backgroundColor: cor.lilasForte, overflow: 'hidden' }}><View style={{ height: 12, width: `${Math.min(100, p.receita.percentual * 100)}%`, backgroundColor: p.receita.percentual > 1 ? '#A61B12' : cor.marca }} /></View>
            <Txt c={cor.suave}>{reais(p.receita.total)} lançados, de {reais(p.receita.limite)}</Txt></Pilha></Pressable>
          <Pilha v={4}><Txt t="secao">Próximos prazos</Txt>{p.proximos.map((i: any, k: number) => <Item key={i.id} titulo={i.titulo} sub={`${dataBr(i.data)}, ${emQuantosDias(i.data)}`} aoTocar={ir(i.rota)} ultimo={k === p.proximos.length - 1} />)}</Pilha>
          {!eu.email && <SemEmail />}
          <Botao tipo="claro" icone="chatbubble-ellipses" aoTocar={ir('/assistente')}>Tirar uma dúvida</Botao>
        </>}</Conteudo>
      </View>
    </ScrollView>
  );
}
