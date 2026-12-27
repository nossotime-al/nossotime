/**
 * 27/12: o iPhone ficou preso no nome nossotime. porque a troca de versão esperava, sem limite, respostas do aparelho e da internet.
 * Espera a promessa só até o prazo; se não respondeu ou falhou, segue com o valor de reserva. Nunca fica esperando para sempre.
 */
export function comPrazo<T>(p: PromiseLike<T> | T, ms: number, reserva: T): Promise<T> {
  return new Promise((ok) => {
    const t = setTimeout(() => ok(reserva), ms)
    const fim = (v: T) => { clearTimeout(t); ok(v) }
    Promise.resolve(p).then(fim, () => fim(reserva))
  })
}
