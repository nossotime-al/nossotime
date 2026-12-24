import { useSyncExternalStore } from 'react'

/*
 * Cartão limpo (dono 24/12 15h05: "poluição zero"): nos sete estilos da tela grande o cartão mostra só o principal e o resto
 * abre no toque. No Cockpit e no celular ele continua como sempre foi.
 */
export const LINHAS_NO_CARTAO = 3
const EVENTOS = ['nt-estilo', 'nt-layout-central', 'hashchange', 'resize']
const ouvir = (f: () => void) => { for (const e of EVENTOS) addEventListener(e, f); return () => { for (const e of EVENTOS) removeEventListener(e, f) } }
export const useCartaoLimpo = () => useSyncExternalStore(ouvir, () => document.documentElement.dataset.estilo === 'novo' && innerWidth >= 700)

/** Para procurar pelo nome sem ligar para acento nem maiúscula. */
export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const SIGLAS = new Set('UBS UPA USF ESF UDA PAM CAPS CER CEO SAMU SUS CTA CRAS CREAS CEMEI CMEI CEI EMEF EMEB CEMED SEMED AL II III IV VI VII VIII IX XI XII'.split(' '))
const MIUDAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'na', 'no'])
/** "USF ROBSON CAVALCANTE DE MELO" vira "USF Robson Cavalcante de Melo". Só mexe no que veio todo em maiúsculas. */
export function nomeCalmo(t: string) {
  if (t.length < 5 || t !== t.toUpperCase() || !/\p{L}{4}/u.test(t)) return t
  return t.split(/(\s+|-|\/|\.)/).map((p, k) => { const m = p.toLowerCase(); return SIGLAS.has(p) || !/\p{L}/u.test(p) ? p : k && MIUDAS.has(m) ? m : m.charAt(0).toUpperCase() + m.slice(1) }).join('')
}

const CURTOS: [RegExp, string][] = [[/^Unidade B[áa]sica de Sa[úu]de\s+(?=\S)/i, 'UBS '], [/^Unidade de Sa[úu]de da Fam[íi]lia\s+(?=\S)/i, 'USF '], [/^Unidade de Refer[êe]ncia em Sa[úu]de\s+(?=\S)/i, 'URS '], [/^Unidade de Pronto Atendimento\s+(?=\S)/i, 'UPA '], [/^Escola Municipal\s+(?=\S)/i, 'E. M. '], [/^Escola Estadual\s+(?=\S)/i, 'E. E. ']]
/** No cartão o nome cabe numa linha: "Unidade Básica de Saúde Vista do Mar" vira "UBS Vista do Mar". Aberto, o nome vem inteiro. */
export const nomeNoCartao = (t: string) => CURTOS.reduce((n, [de, para]) => n.replace(de, para), nomeCalmo(t))
