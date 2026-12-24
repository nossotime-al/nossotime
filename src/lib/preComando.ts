import { esquecerVolta } from './voltaAnalise'

/**
 * Abre o formulário de comando já preenchido (título e descrição). O rascunho passa pela sessão só até o formulário
 * abrir: o NovoItem lê e apaga na hora (src/telas/NovoItem.tsx). Usado pelo "Virar comando" do pente-fino (dono 22/12).
 */
export function abrirComandoPreenchido(titulo: string, descricao: string) {
  esquecerVolta() // comando novo, de outro lugar: não leva a volta de antes
  try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: titulo.slice(0, 80), descricao })) } catch { /* sem sessão: abre o formulário vazio */ }
  location.hash = '#novo'
}
