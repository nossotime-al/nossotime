// As páginas públicas do termo (nossotime.site/termos.html, /privacidade.html, /exclusao-dados.html e /termo.json) saem do
// mesmo texto que o app mostra: src/termo/termo.json. Nada é escrito à mão nelas (dono 27/12: "cada alteração no app se atualiza tudo").
// Roda antes de cada build; a trava (scripts/trava-termo.mjs) barra a publicação se alguma estiver velha.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const marca = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
function blocos(termo, l) {
  const pre = (s) => s.replace('{empresa}', termo.empresa.nome).replace('{cnpj}', termo.empresa.cnpj).replace('{contato}', termo.empresa.contato)
  let h = '', lista = false
  const fecha = () => { if (lista) { h += '</ul>'; lista = false } }
  for (const b0 of l) {
    if (b0 === '{permissoes}') { fecha(); h += '<ul class="perm">' + Object.values(termo.permissoes).map((p) => `<li><b>${esc(p.nome)}</b> (${esc(p.apps.map((a) => termo.apps[a]).join(', '))}): ${esc(p.para)} <i>${esc(p.quando)}</i></li>`).join('') + '</ul>'; continue }
    const b = pre(b0)
    if (b.startsWith('- ')) { if (!lista) { h += '<ul>'; lista = true } h += `<li>${marca(b.slice(2))}</li>`; continue }
    fecha(); h += /^\*\*[^*]+\*\*$/.test(b) ? `<h3>${marca(b.slice(2, -2))}</h3>` : `<p>${marca(b)}</p>`
  }
  fecha(); return h
}
const data = (t) => new Date(t.data + 'T12:00:00-03:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Maceio' })
const pagina = (t, titulo, corpo) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titulo} · Nosso Time</title>
<meta name="robots" content="index,follow">
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:0 auto;padding:32px 20px 60px;color:#1b2433;line-height:1.6}h1{color:#1B3A8C;font-size:1.7rem}h2{color:#1B3A8C;font-size:1.15rem;margin-top:28px}h3{font-size:1rem;margin:18px 0 4px}.marca{font-weight:800;font-size:1.4rem;color:#1B3A8C}.marca span{font-weight:300}.marca i{color:#D9A637;font-style:normal}small{color:#667}nav a{margin-right:14px;color:#1B3A8C}ul.perm i{color:#667}li{margin:4px 0}</style>
</head>
<body>
<div class="marca">nosso<span>time</span><i>.</i></div>
<nav><a href="termos.html">Termos de uso</a><a href="privacidade.html">Privacidade</a><a href="exclusao-dados.html">Exclusão de dados</a></nav>
<h1>${titulo}</h1>
${corpo}
<p><small>Versão ${esc(t.versao)}. Atualizado em ${data(t)}. Este é o mesmo texto que os aplicativos Nosso Time, Time em Campo e Time ADM mostram e pedem para aceitar.</small></p>
</body>
</html>
`
const secoes = (t, l) => l.map((s) => `<h2 id="${s.id}">${esc(s.titulo)}</h2>\n${blocos(t, s.blocos)}`).join('\n')

/** caminho → conteúdo */
export function gerarPaginas(t) {
  const direitos = t.privacidade.find((s) => s.id === 'direitos')
  return {
    'public/termos.html': pagina(t, 'Termos de uso', `<h2 id="regras">Regras de uso</h2>\n<ol>${t.regras.map((r) => `<li>${marca(r)}</li>`).join('')}</ol>\n${secoes(t, t.termo)}`),
    'public/privacidade.html': pagina(t, 'Política de privacidade', secoes(t, t.privacidade)),
    'public/exclusao-dados.html': pagina(t, 'Exclusão de dados', `<p>Você pode pedir que o Nosso Time apague os seus dados pessoais, incluindo os dados recebidos pelo WhatsApp.</p>\n${secoes(t, [direitos])}`),
    'public/termo.json': JSON.stringify(t, null, 2) + '\n',
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = new URL('..', import.meta.url)
  const t = JSON.parse(readFileSync(new URL('src/termo/termo.json', raiz), 'utf8'))
  for (const [c, h] of Object.entries(gerarPaginas(t))) writeFileSync(new URL(c, raiz), h)
  console.log('Páginas do termo geradas (termos, privacidade, exclusão de dados e termo.json).')
}
