/** Um número sorteado para este aparelho: o plano da 8x8 conta aparelhos por mês. Não diz quem é a pessoa. */
export const aparelho = () => { const novo = crypto.randomUUID(); try { const a = localStorage.getItem('nt-video-aparelho'); if (a) return a; localStorage.setItem('nt-video-aparelho', novo) } catch { /* sem armazenamento: vale só agora */ } return novo }
