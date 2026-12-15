/*
 * Proteção das telas (dono 15/12, Modelo "Proteção completa no site"):
 *  - marca d'água fraca com nome, e-mail, data e hora em TODAS as telas (menos o dono);
 *  - tela branca quando sai do app / tenta print (src/lib/protecaoTela.ts);
 *  - ao tentar print: "É para mostrar ao suporte?". Sim: o app tira a foto e manda SÓ ao suporte; a pessoa fica sem a imagem.
 *  - menu "Mostrar ao suporte" dispara o mesmo envio (evento nt-mostrar-suporte).
 * O dono (Time ADM) não tem nada disso: pode tirar print para corrigir falhas. Trava: scripts/travas.mjs.
 */
import { useEffect, useMemo, useState } from 'react'
import { fotoDaTela, ligarProtecao, ouvirTelaBranca, cobrir, descobrir, telaBranca } from '../lib/protecaoTela'
import { mandarPrintSuporte } from '../lib/suporte'
import { dataHora, quemEsta } from '../lib/quemGerou'

export const pedirMostrarAoSuporte = () => dispatchEvent(new Event('nt-mostrar-suporte'))

type Passo = null | 'pergunta' | 'enviando' | 'enviado' | 'negado' | { erro: string }
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const quadro = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))

export function ProtecaoTela({ dono, nome, orgao }: { dono: boolean; nome: string; orgao: string }) {
  const [branca, setBranca] = useState(telaBranca())
  const [passo, setPasso] = useState<Passo>(null)
  const [fotografando, setFotografando] = useState(false)
  const [minuto, setMinuto] = useState(() => Math.floor(Date.now() / 60000))
  useEffect(() => ouvirTelaBranca(setBranca), [])
  useEffect(() => (dono ? undefined : ligarProtecao(() => setPasso((p) => (p === 'enviando' ? p : 'pergunta')))), [dono])
  useEffect(() => { const t = setInterval(() => setMinuto(Math.floor(Date.now() / 60000)), 30000); return () => clearInterval(t) }, [])

  const enviar = async () => {
    setPasso('enviando')
    try {
      // mostra a tela de verdade só o tempo da foto (sem a janela e sem o branco)
      setFotografando(true); descobrir('print'); await quadro(); await espera(60)
      const foto = await fotoDaTela()
      setFotografando(false); cobrir('print')
      await mandarPrintSuporte(foto, { de_nome: nome, app: 'Nosso Time', orgao, tela: location.hash })
      setPasso('enviado')
    } catch (e) {
      setFotografando(false); cobrir('print')
      setPasso({ erro: e instanceof Error ? e.message : 'Não deu para enviar agora.' })
    }
  }
  useEffect(() => {
    const f = () => { if (!dono) { cobrir('print'); setPasso('pergunta') } }
    addEventListener('nt-mostrar-suporte', f); return () => removeEventListener('nt-mostrar-suporte', f)
  }, [dono])
  const fechar = () => { setPasso(null); descobrir('print') }

  // marca d'água: nome · e-mail · data e hora, em diagonal, repetida pela tela toda
  const fundo = useMemo(() => {
    const t = `${quemEsta() || nome} · ${dataHora(minuto * 60000)}`.replace(/[<>&"]/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><text x="0" y="130" transform="rotate(-24 210 110)" font-family="Inter,Arial,sans-serif" font-size="13" fill="rgb(128,128,128)" fill-opacity="0.16">${t}</text></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }, [nome, minuto])
  if (dono) return null
  return (
    <>
      <div className="nt-marca-dagua" aria-hidden="true" style={{ backgroundImage: fundo }} />
      {branca && !fotografando && <div className="nt-tela-branca" data-sem-foto aria-hidden="true"><span>Tela protegida</span></div>}
      {passo && !fotografando && (
        <div className="nt-print-fundo" data-sem-foto role="dialog" aria-modal="true" aria-label="Print da tela">
          <div className="nt-print-janela">
            {passo === 'pergunta' && <>
              <b>Prints não são permitidos no Nosso Time</b>
              <p>É para mostrar ao suporte? Se for, o app envia a tela só para o suporte. Você não fica com a imagem.</p>
              <div className="nt-print-botoes">
                <button className="primario" onClick={() => void enviar()}>Sim, mostrar ao suporte</button>
                <button className="quieto" onClick={() => setPasso('negado')}>Não</button>
              </div>
            </>}
            {passo === 'enviando' && <p>Enviando ao suporte…</p>}
            {passo === 'enviado' && <><b>Enviado ao suporte</b><p>Só o suporte vê esta tela. A resposta chega no Suporte, no menu.</p><button className="primario" onClick={fechar}>Voltar ao app</button></>}
            {passo === 'negado' && <><b>Print não enviado</b><p>Se precisar de um relatório, use os botões de PDF ou planilha da tela.</p><button className="primario" onClick={fechar}>Voltar ao app</button></>}
            {typeof passo === 'object' && <><b>Não deu para enviar</b><p>{passo.erro}</p><button className="primario" onClick={() => void enviar()}>Tentar de novo</button><button className="quieto" onClick={fechar}>Fechar</button></>}
          </div>
        </div>
      )}
    </>
  )
}
