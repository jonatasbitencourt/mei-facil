import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cor, fonte, situacao, type Situacao } from './tema';
import { mascaras, paraIso, dataBr, digitos, reais } from './formato';
import { useSessao } from './sessao';

export type NomeIcone = ComponentProps<typeof Ionicons>['name'];
export const Icone = ({ nome, tam = 22, tinta = cor.tinta }: { nome: NomeIcone; tam?: number; tinta?: string }) => <Ionicons name={nome} size={tam} color={tinta} accessibilityElementsHidden importantForAccessibility="no" />;

const TIPOS = { titulo: { fontFamily: fonte.forte, fontSize: 28, lineHeight: 33 }, secao: { fontFamily: fonte.forte, fontSize: 20, lineHeight: 26 }, forte: { fontFamily: fonte.media, fontSize: 17, lineHeight: 24 }, corpo: { fontFamily: fonte.normal, fontSize: 17, lineHeight: 25 }, menor: { fontFamily: fonte.normal, fontSize: 15, lineHeight: 21 } } satisfies Record<string, TextStyle>;
export function Txt({ t = 'corpo', c = t === 'menor' ? cor.suave : cor.tinta, style, children, ...r }: { t?: keyof typeof TIPOS; c?: string; style?: StyleProp<TextStyle>; children: ReactNode } & ComponentProps<typeof Text>) {
  return <Text accessibilityRole={t === 'titulo' || t === 'secao' ? 'header' : undefined} maxFontSizeMultiplier={1.8} {...r} style={[TIPOS[t], { color: c }, style]}>{children}</Text>;
}
export const Pilha = ({ v = 12, style, children }: { v?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) => <View style={[{ gap: v }, style]}>{children}</View>;
export const Linha = ({ v = 10, style, children }: { v?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: v }, style]}>{children}</View>;

/** Estrutura padrão das telas internas: faixa da marca, conteúdo e rodapé fixo opcional. */
export function Tela({ titulo, sub, voltar = true, aoAtualizar, rodape, acao, passo, children }: { titulo: string; sub?: string; passo?: number; voltar?: boolean; aoAtualizar?: () => Promise<void>; rodape?: ReactNode; acao?: ReactNode; children: ReactNode }) {
  const m = useSafeAreaInsets(), r = useRouter(), { empresa } = useSessao(), [puxando, setPuxando] = useState(false);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ backgroundColor: cor.marca, paddingTop: m.top + 10, paddingBottom: 16, paddingHorizontal: 20 }}>
        <View style={s.meio}>
          <Linha v={6}>
            {voltar && <Pressable onPress={() => (r.canGoBack() ? r.back() : r.replace('/'))} accessibilityRole="button" accessibilityLabel="Voltar" style={{ width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' }}><Icone nome="arrow-back" tinta={cor.branco} tam={24} /></Pressable>}
            <View style={{ flex: 1 }}><Txt t="secao" c={cor.branco} style={{ fontSize: 23, lineHeight: 28 }}>{titulo}</Txt>{sub ? <Txt t="menor" c={cor.lilas}>{sub}</Txt> : null}</View>
            {acao}
          </Linha>
        </View>
      </View>
      {empresa?.demo && <FaixaTeste />}
      <ScrollView key={`${titulo}|${sub}|${passo}`} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: rodape ? 20 : m.bottom + 36 }}
        refreshControl={aoAtualizar ? <RefreshControl refreshing={puxando} tintColor={cor.marca} onRefresh={async () => { setPuxando(true); await aoAtualizar(); setPuxando(false); }} /> : undefined}>
        <View style={[s.meio, { gap: 18 }]}>{children}</View>
      </ScrollView>
      {rodape && <View style={{ borderTopWidth: 1, borderColor: cor.linha, padding: 16, paddingBottom: m.bottom + 14, backgroundColor: cor.fundo }}><View style={[s.meio, { gap: 10 }]}>{rodape}</View></View>}
    </KeyboardAvoidingView>
  );
}
export const FaixaTeste = () => <View style={{ backgroundColor: cor.tinta, paddingVertical: 6, paddingHorizontal: 20 }}><Txt t="menor" c={cor.branco} style={{ textAlign: 'center' }}>Dados de teste. Esta empresa não existe.</Txt></View>;

export function Botao({ children, aoTocar, tipo = 'cheio', icone, ocupado, desligado, style }: { children: string; aoTocar: () => void; tipo?: 'cheio' | 'claro' | 'texto' | 'perigo' | 'inverso'; icone?: NomeIcone; ocupado?: boolean; desligado?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = { cheio: [cor.marca, cor.branco], claro: [cor.lilas, cor.marcaEscura], texto: ['transparent', cor.marca], perigo: [situacao.vermelho.fundo, situacao.vermelho.texto], inverso: [cor.branco, cor.marcaEscura] }[tipo], off = desligado || ocupado;
  return (
    <Pressable onPress={aoTocar} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy: ocupado }}
      style={({ pressed }) => [{ minHeight: tipo === 'texto' ? 44 : 54, borderRadius: 12, backgroundColor: p[0], paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      {ocupado ? <ActivityIndicator color={p[1]} /> : icone ? <Icone nome={icone} tinta={p[1]} /> : null}
      <Txt t="forte" c={p[1]} style={{ flexShrink: 1, textAlign: 'center' }}>{children}</Txt>
    </Pressable>
  );
}

interface PropsCampo { rotulo: string; valor: string; aoMudar: (v: string) => void; dica?: string; erro?: string | null; mascara?: keyof typeof mascaras; opcional?: boolean }
export function Campo({ rotulo, valor, aoMudar, dica, erro, mascara, opcional, style, ...r }: PropsCampo & Omit<ComponentProps<typeof TextInput>, 'value' | 'onChangeText'>) {
  const [foco, setFoco] = useState(false), id = useId();
  return (
    <View style={{ gap: 6 }}>
      <Txt t="forte" nativeID={id}>{rotulo}{opcional ? <Text style={{ fontFamily: fonte.normal, color: cor.suave }}> (opcional)</Text> : null}</Txt>
      <TextInput accessibilityLabel={rotulo} accessibilityLabelledBy={id} accessibilityHint={dica} placeholderTextColor="#7C7C9A" keyboardType={mascara && mascara !== 'cnpj' ? 'number-pad' : undefined} autoCapitalize={mascara === 'cnpj' ? 'characters' : undefined} {...r}
        value={mascara ? mascaras[mascara](valor) : valor} onChangeText={(v) => aoMudar(mascara ? mascaras[mascara](v) : v)} onFocus={(e) => { setFoco(true); r.onFocus?.(e); }} onBlur={(e) => { setFoco(false); r.onBlur?.(e); }}
        style={[{ minHeight: 54, borderWidth: foco ? 2 : 1, borderColor: erro ? situacao.vermelho.texto : foco ? cor.marca : '#A9A6C6', borderRadius: 12, paddingHorizontal: foco ? 14 : 15, fontFamily: fonte.normal, fontSize: 18, color: cor.tinta, backgroundColor: cor.fundo }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, r.multiline ? { paddingVertical: 14, minHeight: 90, textAlignVertical: 'top' } : null, style]} />
      {erro ? <Txt t="menor" c={situacao.vermelho.texto} accessibilityLiveRegion="polite">{erro}</Txt> : dica ? <Txt t="menor">{dica}</Txt> : null}
    </View>
  );
}
/** Recebe e devolve AAAA-MM-DD ('' enquanto incompleta). */
export function CampoData({ valor, aoMudar, erro, ...r }: Omit<PropsCampo, 'mascara'>) {
  const [txt, setTxt] = useState(valor ? dataBr(valor) : '');
  // Se a tela trocar a data por fora, o texto acompanha; enquanto a pessoa digita, nada muda.
  if (valor && paraIso(txt) !== valor) setTxt(dataBr(valor));
  return <Campo {...r} mascara="data" placeholder="dd/mm/aaaa" valor={txt} erro={erro ?? (txt.length === 10 && !paraIso(txt) ? 'Essa data não existe.' : null)} aoMudar={(v) => { setTxt(v); aoMudar(paraIso(v) ?? ''); }} />;
}
export function CampoValor({ valor, aoMudar, ...r }: Omit<PropsCampo, 'valor' | 'aoMudar' | 'mascara'> & { valor: number; aoMudar: (n: number) => void }) {
  return <Campo {...r} valor={reais(valor)} keyboardType="number-pad" aoMudar={(v) => aoMudar(Math.min(Number(digitos(v)) / 100, 99_999_999))} />;
}
export function CampoNumero({ valor, aoMudar, decimal, ...r }: Omit<PropsCampo, 'valor' | 'aoMudar' | 'mascara'> & { valor: number; aoMudar: (n: number) => void; decimal?: boolean }) {
  const [txt, setTxt] = useState(valor ? String(valor).replace('.', ',') : '');
  return <Campo {...r} valor={txt} placeholder="0" keyboardType={decimal ? 'decimal-pad' : 'number-pad'} aoMudar={(v) => { const l = decimal ? v.replace(/[^\d,]/g, '').replace(/(,.*),/g, '$1').slice(0, 7) : digitos(v).slice(0, 4); setTxt(l); aoMudar(Number(l.replace(',', '.')) || 0); }} />;
}

export function Escolha<T extends string>({ rotulo, opcoes, valor, aoMudar }: { rotulo?: string; opcoes: { v: T; nome: string; sub?: string; icone?: NomeIcone }[]; valor: T | null; aoMudar: (v: T) => void }) {
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
      {rotulo && <Txt t="forte">{rotulo}</Txt>}
      {opcoes.map((o) => { const on = o.v === valor; return (
        <Pressable key={o.v} onPress={() => aoMudar(o.v)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.sub ? `${o.nome}. ${o.sub}` : o.nome}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 56, paddingVertical: 12, paddingHorizontal: 15, borderRadius: 12, borderWidth: on ? 2 : 1, margin: on ? 0 : 1, borderColor: on ? cor.marca : cor.linha, backgroundColor: on ? cor.lilas : cor.fundo }}>
          <Icone nome={on ? 'radio-button-on' : 'radio-button-off'} tinta={on ? cor.marca : cor.suave} />
          <View style={{ flex: 1 }}><Txt t="forte">{o.nome}</Txt>{o.sub ? <Txt t="menor">{o.sub}</Txt> : null}</View>
          {o.icone && <Icone nome={o.icone} tinta={cor.marca} tam={26} />}
        </Pressable>); })}
    </View>
  );
}
export function Marcar({ valor, aoMudar, children }: { valor: boolean; aoMudar: (v: boolean) => void; children: string }) {
  return <Pressable onPress={() => aoMudar(!valor)} accessibilityRole="checkbox" accessibilityState={{ checked: valor }} accessibilityLabel={children} style={{ flexDirection: 'row', gap: 12, minHeight: 48, alignItems: 'center' }}>
    <Icone nome={valor ? 'checkbox' : 'square-outline'} tinta={valor ? cor.marca : cor.suave} tam={26} /><Txt style={{ flex: 1 }}>{children}</Txt></Pressable>;
}
/** Situação sempre com ícone e texto: a cor nunca é a única pista. */
export function Etiqueta({ c, children }: { c: Situacao; children: string }) {
  const x = situacao[c];
  return <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: x.fundo, borderRadius: 7, paddingLeft: 7, paddingRight: 10, paddingVertical: 4 }}><Icone nome={x.icone} tam={16} tinta={x.texto} /><Txt t="menor" c={x.texto} style={{ fontFamily: fonte.media, flexShrink: 1 }}>{children}</Txt></View>;
}
export function Aviso({ c = 'neutro', titulo, children }: { c?: Situacao; titulo?: string; children: ReactNode }) {
  const x = situacao[c];
  return <View style={{ flexDirection: 'row', gap: 11, backgroundColor: x.fundo, borderRadius: 12, padding: 14 }}><Icone nome={c === 'neutro' ? 'information-circle' : x.icone} tinta={x.texto} /><View style={{ flex: 1, gap: 2 }}>{titulo ? <Txt t="forte" c={x.texto}>{titulo}</Txt> : null}{typeof children === 'string' ? <Txt t="menor" c={x.texto} style={{ fontSize: 16, lineHeight: 23 }}>{children}</Txt> : children}</View></View>;
}
export const Bloco = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ backgroundColor: cor.papel, borderRadius: 16, padding: 18, gap: 12 }, style]}>{children}</View>;
export function Item({ titulo, sub, direita, icone, aoTocar, ultimo, selecionado, abaixo }: { abaixo?: ReactNode; titulo: string; sub?: string | null; direita?: ReactNode; icone?: NomeIcone; aoTocar?: () => void; ultimo?: boolean; selecionado?: boolean }) {
  const corpo = <>
    {icone && <Icone nome={icone} tinta={cor.marca} tam={24} />}
    <View style={{ flex: 1, gap: 1 }}><Txt t="forte">{titulo}</Txt>{sub ? <Txt t="menor">{sub}</Txt> : null}{abaixo ? <View style={{ marginTop: 5 }}>{abaixo}</View> : null}</View>
    {typeof direita === 'string' ? <Txt t="forte">{direita}</Txt> : direita}
    {aoTocar && selecionado === undefined ? <Icone nome="chevron-forward" tinta={cor.suave} tam={18} /> : null}</>;
  const st: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 60, paddingVertical: 11, borderBottomWidth: ultimo ? 0 : 1, borderColor: cor.linha };
  return aoTocar ? <Pressable onPress={aoTocar} accessibilityRole={selecionado === undefined ? 'button' : 'checkbox'} accessibilityState={selecionado === undefined ? undefined : { checked: selecionado }} style={({ pressed }) => [st, pressed && { opacity: 0.6 }]}>{corpo}</Pressable> : <View style={st}>{corpo}</View>;
}
export const Dado = ({ nome, valor, forte }: { nome: string; valor: string; forte?: boolean }) => <Linha style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}><Txt t={forte ? 'forte' : 'corpo'} c={forte ? cor.tinta : cor.suave} style={{ flex: 1 }}>{nome}</Txt><Txt t="forte" style={{ textAlign: 'right', maxWidth: '60%', fontVariant: ['tabular-nums'] }}>{valor}</Txt></Linha>;

export function Conteudo<T>({ d, vazio, children }: { d: { dados: T | null; erro: string | null; recarregar: () => Promise<void> }; vazio?: { quando: (x: T) => boolean; icone: NomeIcone; titulo: string; texto: string; acao?: ReactNode }; children: (x: T) => ReactNode }) {
  if (d.dados) return vazio?.quando(d.dados) ? <Vazio {...vazio} /> : <>{d.erro && <Aviso c="amarelo">{`Mostrando os últimos dados carregados. ${d.erro}`}</Aviso>}{children(d.dados)}</>;
  if (d.erro) return <Vazio icone="cloud-offline-outline" titulo="Não deu para carregar" texto={d.erro} acao={<Botao tipo="claro" icone="refresh" aoTocar={d.recarregar}>Tentar de novo</Botao>} />;
  return <View style={{ paddingVertical: 60 }}><ActivityIndicator size="large" color={cor.marca} accessibilityLabel="Carregando" /></View>;
}
export const Vazio = ({ icone, titulo, texto, acao }: { icone: NomeIcone; titulo: string; texto: string; acao?: ReactNode }) => <View style={{ alignItems: 'center', gap: 12, paddingVertical: 36 }}><Icone nome={icone} tam={46} tinta={cor.marca} /><Txt t="secao" style={{ textAlign: 'center' }}>{titulo}</Txt><Txt c={cor.suave} style={{ textAlign: 'center', maxWidth: 420 }}>{texto}</Txt>{acao}</View>;
export const Etapas = ({ atual, total }: { atual: number; total: number }) => <View accessibilityLabel={`Etapa ${atual} de ${total}`} style={{ gap: 7 }}><Linha v={5}>{Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < atual ? cor.marca : cor.lilasForte }} />)}</Linha><Txt t="menor">Etapa {atual} de {total}</Txt></View>;
export const Lista = ({ itens }: { itens: string[] }) => <Pilha v={10}>{itens.map((x, i) => <Linha key={i} style={{ alignItems: 'flex-start' }} v={12}><View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: cor.lilas, alignItems: 'center', justifyContent: 'center' }}><Txt t="menor" c={cor.marcaEscura} style={{ fontFamily: fonte.media }}>{i + 1}</Txt></View><Txt style={{ flex: 1 }}>{x}</Txt></Linha>)}</Pilha>;

/** A "guia" é o objeto central do app: papel destacável com valor e vencimento. */
export function Guia({ nome, competencia, valor, vencimento, prazo, c, estado, obs, recorte = cor.lilas, children }: { recorte?: string; nome: string; competencia: string; valor: string; vencimento: string; prazo?: string; c: Situacao; estado: string; obs?: string; children?: ReactNode }) {
  return (
    <View style={{ backgroundColor: cor.branco, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: cor.lilasForte }}>
      <View style={{ padding: 18, gap: 12 }}>
        <Linha style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}><View><Txt t="secao">{nome}</Txt><Txt t="menor">{competencia}</Txt></View><Etiqueta c={c}>{estado}</Etiqueta></Linha>
        <Linha style={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <View><Txt t="menor">Valor</Txt><Txt style={{ fontFamily: fonte.forte, fontSize: 31, lineHeight: 38, fontVariant: ['tabular-nums'] }}>{valor}</Txt></View>
          <View style={{ alignItems: 'flex-end' }}><Txt t="menor">{prazo ?? 'Vencimento'}</Txt><Txt t="secao" style={{ fontVariant: ['tabular-nums'] }}>{vencimento}</Txt></View>
        </Linha>
        {obs ? <Txt t="menor">{obs}</Txt> : null}
      </View>
      <View style={{ height: 20, justifyContent: 'center' }}>
        <View style={{ borderTopWidth: 2, borderStyle: 'dashed', borderColor: cor.lilasForte, marginHorizontal: 16 }} />
        {(['left', 'right'] as const).map((l) => <View key={l} style={{ position: 'absolute', [l]: -11, width: 20, height: 20, borderRadius: 10, backgroundColor: recorte, borderWidth: recorte === cor.lilas ? 1 : 0, borderColor: cor.lilasForte }} />)}
      </View>
      <View style={{ padding: 16, paddingTop: 8, gap: 10 }}>{children}</View>
    </View>
  );
}

// ---- Mensagens e confirmações: iguais em Android, iOS e web ----
interface Pedido { titulo: string; texto: string; sim: string; perigo?: boolean; ok: (v: boolean) => void }
let mostrar: (m: { texto: string; c: Situacao }) => void = () => {}, perguntar: (p: Pedido) => void = (p) => p.ok(false);
export const avisar = (texto: string, c: Situacao = 'neutro') => mostrar({ texto, c });
export const confirmar = (titulo: string, texto: string, sim: string, perigo = false) => new Promise<boolean>((ok) => perguntar({ titulo, texto, sim, perigo, ok }));
export function Mensagens() {
  const m = useSafeAreaInsets(), [msg, setMsg] = useState<{ texto: string; c: Situacao } | null>(null), [ped, setPed] = useState<Pedido | null>(null);
  useEffect(() => { mostrar = setMsg; perguntar = setPed; }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 4000 + msg.texto.length * 45); return () => clearTimeout(t); }, [msg]);
  const fechar = (v: boolean) => { ped?.ok(v); setPed(null); };
  return <>
    {msg && <View style={{ position: 'absolute', left: 16, right: 16, bottom: m.bottom + 84, alignItems: 'center', pointerEvents: 'box-none' }}>
      <Pressable onPress={() => setMsg(null)} accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: cor.tinta, borderRadius: 12, padding: 15, flexDirection: 'row', gap: 11, maxWidth: 560, alignItems: 'center' }}>
        <Icone nome={situacao[msg.c].icone} tinta={situacao[msg.c].fundo} /><Txt c={cor.branco} style={{ flexShrink: 1 }}>{msg.texto}</Txt></Pressable></View>}
    <Modal visible={Boolean(ped)} transparent animationType="fade" onRequestClose={() => fechar(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(21,21,58,.6)', justifyContent: 'center', padding: 22 }}>{ped && <View accessibilityViewIsModal style={{ backgroundColor: cor.fundo, borderRadius: 18, padding: 22, gap: 14, width: '100%', maxWidth: 460, alignSelf: 'center' }}>
        <Txt t="secao">{ped.titulo}</Txt><Txt>{ped.texto}</Txt><Botao tipo={ped.perigo ? 'perigo' : 'cheio'} aoTocar={() => fechar(true)}>{ped.sim}</Botao><Botao tipo="texto" aoTocar={() => fechar(false)}>Voltar</Botao></View>}</View>
    </Modal></>;
}
const s = StyleSheet.create({ meio: { width: '100%', maxWidth: 720, alignSelf: 'center' } });
