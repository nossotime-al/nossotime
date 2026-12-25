import { esquecerVolta } from './voltaAnalise'
import { paraCampo } from './modelo'

/**
 * Abre o formulário de comando já preenchido (título e descrição). O rascunho passa pela sessão só até o formulário
 * abrir: o NovoItem lê e apaga na hora (src/telas/NovoItem.tsx). Usado pelo "Virar comando" do pente-fino (dono 22/12).
 */
export function abrirComandoPreenchido(titulo: string, descricao: string, /** quando vence; sem ele, o formulário usa os 2 dias de sempre */ prazo?: number) {
  esquecerVolta() // comando novo, de outro lugar: não leva a volta de antes
  try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: titulo.slice(0, 80), descricao, ...(prazo ? { prazo: paraCampo(prazo) } : {}) })) } catch { /* sem sessão: abre o formulário vazio */ }
  location.hash = '#novo'
}
