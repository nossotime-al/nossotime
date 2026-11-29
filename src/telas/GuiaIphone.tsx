/*
 * Guia do iPhone: a Apple só deixa o site mandar alertas quando ele está instalado
 * na Tela de Início (iOS 16.4 ou mais novo) e aberto pelo ícone. Fora disso, mostramos o passo a passo.
 */
const ua = navigator.userAgent
const versao = (() => { const m = ua.match(/OS (\d+)_(\d+)/); return m ? Number(m[1]) + Number(m[2]) / 100 : 99 })()
const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
export const precisaGuiaIphone = () => {
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  return ios && !('Notification' in window)
}

export function GuiaIphone({ fechar, nome }: { fechar: () => void; nome: string }) {
  const antigo = versao < 16.04
  const ja = instalado()
  const passo1 = /CriOS/.test(ua) ? 'No Chrome, toque em Compartilhar (o quadrado com a seta ⬆️, ao lado do endereço).'
    : /FxiOS/.test(ua) ? 'No Firefox, toque no menu ☰ e depois em Compartilhar.'
    : 'No Safari, toque em Compartilhar: o quadrado com a seta ⬆️ na barra de baixo.'
  return (
    <div className="guia-fundo" onClick={fechar}>
      <div className="guia-caixa" role="dialog" aria-label="Alertas no iPhone" onClick={(e) => e.stopPropagation()}>
        <h2>🔔 Alertas no iPhone</h2>
        {antigo ? (
          <p>Este iPhone está com o sistema antigo. Para receber alertas, atualize em <b>Ajustes › Geral › Atualização de Software</b> (precisa ser iOS 16.4 ou mais novo). Depois volte aqui.</p>
        ) : ja ? (
          <p>O app já está instalado, mas o iPhone ainda não liberou os alertas. Feche o app por completo, abra de novo pelo ícone e toque em <b>🔔 Ativar alertas</b>. Se não aparecer, atualize o iPhone em <b>Ajustes › Geral › Atualização de Software</b>.</p>
        ) : (
          <>
            <p>No iPhone, a Apple só deixa os alertas funcionarem com o app instalado. Leva 30 segundos:</p>
            <ol>
              <li>{passo1}</li>
              <li>Role a lista e toque em <b>“Adicionar à Tela de Início”</b>, depois em <b>Adicionar</b>.</li>
              <li>Feche o navegador e abra o <b>{nome}</b> pelo ícone novo na tela do iPhone.</li>
              <li>Entre e toque em <b>🔔 Ativar alertas</b>. Quando o iPhone perguntar, toque em <b>Permitir</b>.</li>
            </ol>
          </>
        )}
        <button className="primario" onClick={fechar}>Entendi</button>
      </div>
    </div>
  )
}
