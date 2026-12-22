/** Verde, amarelo e vermelho são só para situação de obrigação. A marca usa azul-ultramar e lilás. */
export const cor = {
  marca: '#2438D6', marcaEscura: '#1A2796', lilas: '#E8E5FC', lilasForte: '#C9C2F7', fundo: '#FFFFFF', papel: '#F6F5FD', tinta: '#15153A', suave: '#55557A', linha: '#DCDAEE', branco: '#FFFFFF',
};
export type Situacao = 'verde' | 'amarelo' | 'vermelho' | 'neutro';
export const situacao = {
  verde: { texto: '#0A6B42', fundo: '#DDF4E7', icone: 'checkmark-circle' }, amarelo: { texto: '#7A4B00', fundo: '#FFEFC2', icone: 'time' },
  vermelho: { texto: '#A61B12', fundo: '#FDE3E0', icone: 'alert-circle' }, neutro: { texto: '#46466B', fundo: '#ECEBF5', icone: 'help-circle' },
} as const;
export const fonte = { normal: 'AtkinsonHyperlegibleNext_400Regular', media: 'AtkinsonHyperlegibleNext_600SemiBold', forte: 'AtkinsonHyperlegibleNext_800ExtraBold' };
