import * as Device from 'expo-device';
import * as Local from 'expo-local-authentication';
import { Platform } from 'react-native';
import { gravar, ler } from './cofre';

export const aparelho = () => (Platform.OS === 'web' ? 'Navegador' : `${Device.modelName ?? 'Celular'} (${Platform.OS === 'ios' ? 'iOS' : 'Android'})`);
const temBloqueio = async () => Platform.OS !== 'web' && (await Local.getEnrolledLevelAsync()) !== Local.SecurityLevel.NONE;
/** Sem senha, quem protege os dados é o bloqueio do celular: já começa ligado se o celular tiver um. */
export const ligarProtecao = async () => { if ((await ler('biometria')) === null && await temBloqueio()) await gravar('biometria', '1'); };
/** Confirma que é a pessoa dona do celular antes de baixar ou apagar dados. */
export async function confirmarDono(motivo: string) {
  if (await temBloqueio() && !(await Local.authenticateAsync({ promptMessage: motivo })).success) throw new Error('Não foi possível confirmar que é você. Tente de novo.');
}
/** CNPJ digitado na tela de entrada, levado para a próxima tela sem passar pelo endereço. */
let cnpjDigitado = '';
export const levarCnpj = (v: string) => { cnpjDigitado = v; };
export const cnpjLevado = () => cnpjDigitado;
