export type Anexo = { id: string; nome: string; url?: string; tipo: 'imagem' | 'arquivo' }

/** Anexos dentro do próprio cartão (opção 1): imagens numa faixa que rola para o lado; arquivos viram linha. */
export function AnexosSlim({ anexos }: { anexos: Anexo[] }) {
  if (anexos.length === 0) return null
  const imagens = anexos.filter((a) => a.tipo === 'imagem' && a.url)
  const arquivos = anexos.filter((a) => a.tipo !== 'imagem' || !a.url)
  return (
    <div style={{ marginTop: 10 }}>
      {imagens.length > 0 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {imagens.map((a) => (
            <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" style={{ flex: '0 0 120px', height: 72, borderRadius: 10, overflow: 'hidden', display: 'block' }}>
              <img src={a.url} alt={a.nome} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </a>
          ))}
        </div>
      )}
      {arquivos.map((a) => <div key={a.id} style={{ fontSize: 13, color: 'var(--tx-suave, #5b6b7d)', marginTop: 6 }}>📎 {a.nome}</div>)}
    </div>
  )
}
