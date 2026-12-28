/*
 * Quem rola a tela (dono 28/12, "Não do iPhone, corrija geral!"). No celular a página fica parada e só o conteúdo rola, dentro do
 * body (estilo.css): assim nada preso na tela (barra de baixo, Timi) tem como subir junto. Na tela grande rola a janela, como antes.
 * Para subir, descer ou saber a rolagem, use sempre estas funções; window.scrollTo não mexe em nada no celular.
 */
/** A página está parada e quem rola é o body? */
export const telaParada = () => getComputedStyle(document.documentElement).overflowY === 'hidden' && getComputedStyle(document.body).overflowY !== 'visible'
export const caixaDaTela = (): HTMLElement => (telaParada() ? document.body : (document.scrollingElement as HTMLElement | null) ?? document.documentElement)
export const rolagemDaTela = () => caixaDaTela().scrollTop
export const rolarTela = (o: ScrollToOptions) => caixaDaTela().scrollTo(o)
export const rolarTelaMais = (o: ScrollToOptions) => caixaDaTela().scrollBy(o)
