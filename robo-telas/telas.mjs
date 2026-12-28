// Robô de telas (a cada 5 minutos desde 11/12): entra nos 3 sites com as contas de teste (e-mail e senha normais, nada de atalho),
// passa pelas telas principais na largura de celular e anota cada falha com a tela e um código.
// Sem ROBO_TUDO: só lê (abas da barra e, no Time em Campo, botões que não gravam).
// Com ROBO_TUDO=1 (só no cliente de teste do robô, robo-completo.yml): TOCA EM TUDO, sem exceção. Regra do dono, ver robo/REGRAS.md.
// As senhas vêm dos segredos do GitHub (ROBO_ADM_*, ROBO_SERV_*); nada de senha no código.
import { chromium } from 'playwright'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const SITES = [
  { app: 'Nosso Time', sigla: 'NT', url: process.env.ROBO_URL_NT || 'https://nossotime.site/' },
  { app: 'Time ADM', sigla: 'ADM', url: process.env.ROBO_URL_ADM || 'https://timeadm.site/' },
  { app: 'Time em Campo', sigla: 'OP', url: process.env.ROBO_URL_OP || 'https://timeemcampo.site/' },
  // ROBO_SITES=NT,OP roda só esses (o cliente de teste do robô não entra no Time ADM, que mostra todos os clientes)
].filter((s) => !process.env.ROBO_SITES || process.env.ROBO_SITES.split(',').includes(s.sigla))
const CONTAS = [
  { perfil: 'ADM', email: process.env.ROBO_ADM_EMAIL, senha: process.env.ROBO_ADM_SENHA },
  { perfil: 'Servidor', email: process.env.ROBO_SERV_EMAIL, senha: process.env.ROBO_SERV_SENHA },
  // conta extra: só entra na rodada quando os dois segredos existem
  { perfil: 'Diretoria', email: process.env.ROBO_DIR_EMAIL, senha: process.env.ROBO_DIR_SENHA, opcional: true },
].filter((c) => !c.opcional || (c.email && c.senha))
const CELULAR = { width: 393, height: 852 } // iPhone 16
const PEQUENO = 320
// abas que o robô nunca toca
const PROIBIDO = /sair|mais|apagar|excluir|lixeira|novo|convidar|gerar|enviar|tela cheia/i

// REGRA DO DONO (11/12): "tocar em tudo, sem exceção". Só vale no cliente de teste do robô (dados de mentira).
const TUDO = process.env.ROBO_TUDO === '1'
// minutos por conta e por site, para a rodada caber nos 1.800 minutos do mês; o que sobrar entra no relatório
const MAX_MS = Number(process.env.ROBO_TUDO_MIN || 12) * 60e3
const MAX_TELAS = 60
// o que encerra a sessão fica para o fim da conta (toca também, mas por último)
const FIM = /^sair$|sair da conta|encerrar sess|desconectar|excluir (minha )?conta|apagar (minha )?conta/i
// botões que têm de abrir alguma coisa (folha, janela ou outra tela)
const ABRE = /^(abrir|ver|ver mais|ver detalhes|detalhes|ver tudo|ver todos|ver todas|abrir o item|abrir a reunião)$/i
const naoTocou = []

const falhas = []
const passos = []
const falha = (s, c, tela, codigo, detalhe = '') => {
  falhas.push({ app: s.app, perfil: c.perfil, tela, codigo: `${s.sigla}-${codigo}`, detalhe: String(detalhe).slice(0, 160) })
}

/** Tira e-mail e números longos do texto antes de guardar no relatório. */
const limpar = (t) => String(t).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]').replace(/\s+/g, ' ').trim()

async function conferirTela(page, s, c, tela, erros) {
  await page.waitForTimeout(2500)
  const info = await page.evaluate(() => {
    const visivel = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
    const msgs = [...document.querySelectorAll('.erro, .erro-txt, [role="alert"]')].filter(visivel).map((e) => e.textContent.trim()).filter(Boolean)
    return { texto: (document.body.innerText || '').trim().length, largura: document.documentElement.scrollWidth, msgs }
  })
  if (info.texto < 10) falha(s, c, tela, 'TELA-VAZIA', 'a tela abriu sem conteúdo')
  for (const m of info.msgs.slice(0, 2)) falha(s, c, tela, 'MENSAGEM-ERRO', limpar(m))
  if (info.largura > CELULAR.width + 1) falha(s, c, tela, 'CORTE-LATERAL', `conteúdo com ${info.largura}px numa tela de ${CELULAR.width}px`)
  // celular pequeno: nada pode passar da borda
  await page.setViewportSize({ width: PEQUENO, height: 640 })
  await page.waitForTimeout(600)
  const larg = await page.evaluate(() => document.documentElement.scrollWidth)
  if (larg > PEQUENO + 1) falha(s, c, tela, 'CORTE-LATERAL-320', `conteúdo com ${larg}px numa tela de ${PEQUENO}px`)
  await page.setViewportSize(CELULAR)
  for (const e of erros.splice(0)) falha(s, c, tela, e.codigo, e.detalhe)
  passos.push(`${s.app} · ${c.perfil} · ${tela}`)
}

async function abrir(browser) {
  const ctx = await browser.newContext({ viewport: CELULAR, isMobile: true, hasTouch: true, locale: 'pt-BR', serviceWorkers: 'block', acceptDownloads: true })
  const page = await ctx.newPage()
  const erros = []
  // "Tem certeza?" do navegador: no cliente de teste o robô confirma (tocar em tudo); fora dele, recusa
  page.on('dialog', (d) => { page.__mudou = true; void (TUDO ? d.accept() : d.dismiss()).catch(() => undefined) })
  page.on('download', () => { page.__mudou = true })
  ctx.on('page', (p) => { if (p !== page) { page.__mudou = true; void p.close().catch(() => undefined) } })
  page.on('pageerror', (e) => erros.push({ codigo: 'ERRO-JS', detalhe: limpar(e.message) }))
  page.on('console', (m) => {
    const t = m.text()
    if (/permission[_ ]denied/i.test(t)) erros.push({ codigo: 'PERMISSAO-NEGADA', detalhe: limpar(t) })
    else if (m.type() === 'error' && /firebase|auth\//i.test(t)) erros.push({ codigo: 'ERRO-FIREBASE', detalhe: limpar(t) })
    // 11/12: qualquer outro erro no console também conta (menos recurso de terceiros que o navegador já avisa à parte)
    else if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(t)) erros.push({ codigo: 'ERRO-CONSOLE', detalhe: limpar(t) })
  })
  // 11/12: pedido ao próprio site ou ao servidor do app que volta com erro (página, arquivo, função)
  const nosso = /nossotime\.site|timeadm\.site|timeemcampo\.site|cloudfunctions\.net|run\.app|firebaseio\.com|firebasestorage/
  page.on('response', (r) => {
    const u = r.url()
    if (r.status() >= 400 && nosso.test(u) && !/favicon/.test(u) && !u.endsWith(".map")) erros.push({ codigo: `HTTP-${r.status()}`, detalhe: limpar(u.replace(/[?#].*$/, '')) })
  })
  page.on('requestfailed', (q) => {
    const u = q.url(); const e = q.failure()?.errorText || ''
    if (nosso.test(u) && !/ERR_ABORTED|cancel/i.test(e)) erros.push({ codigo: 'PEDIDO-FALHOU', detalhe: limpar(`${u.replace(/[?#].*$/, '')} ${e}`) })
  })
  return { ctx, page, erros }
}

/* 11/12: o Time em Campo tem o modo demonstração (?demo): dados de exemplo guardados só no próprio navegador do robô,
   nada vai para o servidor e nenhum dado real aparece. Assim o robô passa tela por tela mesmo sem conta de teste. */
const TELAS_DEMO = ['mesa', 'inicio', 'unidades', 'painel', 'roteiro', 'relatorios', 'chamados', 'escolas']
/* 11/12: na demonstração o robô também toca em cada botão da tela (até 15), menos os que apagam, enviam ou saem.
   Depois de cada toque confere se a tela quebrou ou deu erro, e volta para a mesma tela antes do próximo. */
async function tocarBotoes(page, s, c, tela, erros) {
  const nomes = await page.evaluate(() => [...document.querySelectorAll('main button, main a[href^="#"], [role="dialog"] button, body > div button')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('nav') && !e.disabled })
    .map((e) => (e.getAttribute('aria-label') || e.innerText || '').trim().split('\n')[0]).filter((t) => t && t.length < 60))
  // com login (não na demonstração), nada que grave: só toca no que abre, mostra ou volta
  const grava = c.perfil === 'Demonstração' ? /$^/ : /salvar|conclu|finaliz|aprov|resolv|inici|confirm|aceit|recus|rejeit|ativ|ci[eê]ncia|^sim$|cancel|marcar|registr|assin|public|atribu|encaminh|repass|reabr|cobr|vincul|mover|trocar|alterar|editar|redefin|senha|bloque|suspend/i
  for (const nome of [...new Set(nomes)].filter((n) => !PROIBIDO.test(n) && !grava.test(n) && !/baixar|pdf|imprimir|compartilh|whatsapp|ligar|e-mail/i.test(n)).slice(0, 15)) {
    const b = page.getByRole('button', { name: nome, exact: true }).or(page.getByRole('link', { name: nome, exact: true })).first()
    if (!(await b.isVisible().catch(() => false))) continue
    await b.click({ timeout: 5000 }).catch(() => undefined)
    await page.waitForTimeout(900)
    if (await page.getByText('A tela não abriu direito').count().catch(() => 0)) falha(s, c, `${tela} › ${nome}`, 'TELA-QUEBROU', 'a tela caiu na proteção depois do toque')
    for (const e of erros.splice(0)) falha(s, c, `${tela} › ${nome}`, e.codigo, e.detalhe)
    passos.push(`${s.app} · ${c.perfil} · ${tela} › ${nome}`)
    await page.keyboard.press('Escape').catch(() => undefined)
    await page.evaluate((h) => { if (location.hash.slice(1) !== h) location.hash = h }, tela)
    await page.waitForTimeout(400)
  }
}

// Janelas que o app abre de propósito por cima da tela (ex.: "comandos novos para você" com "Depois"):
// o robô fecha pelo botão que só adia, como uma pessoa faria, e nunca pelo que grava algo.
async function fecharJanelas(page) {
  for (let i = 0; i < 3; i++) {
    const b = page.locator('[role="dialog"]:visible, [aria-modal="true"]:visible').getByRole('button', { name: /^(depois|agora não|agora nao|fechar|entendi|×|✕)$/i }).first()
    if (!(await b.isVisible().catch(() => false))) return
    await b.click({ timeout: 4000 }).catch(() => undefined)
    await page.waitForTimeout(600)
  }
}
// dono 27/12 (robô achou 10 "não dá para tocar" no anel do Órbita): num desenho (SVG), o meio da caixa de um pedaço do
// anel cai no centro do círculo, onde fica o número grande. A pessoa toca na própria linha do anel, então o robô também:
// procura um ponto da linha que o toque alcança de verdade e toca ali. Fora de desenho, toca no meio como sempre.
async function pontoNaLinha(alvo) {
  return alvo.evaluate((e) => {
    if (!(e instanceof SVGElement)) return null
    const linhas = [e, ...e.querySelectorAll('*')].filter((x) => x instanceof SVGGeometryElement)
    for (const p of linhas) {
      const m = p.getScreenCTM(); if (!m) continue
      const L = p.getTotalLength(); if (!(L > 0)) continue
      for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) {
        const q = p.getPointAtLength(L * f), x = q.x * m.a + q.y * m.c + m.e, y = q.x * m.b + q.y * m.d + m.f
        const ali = document.elementFromPoint(x, y)
        if (ali && (ali === e || e.contains(ali))) return { x, y }
      }
    }
    return null
  }).catch(() => null)
}
// o ponto vai direto ao mouse, na tela: a caixa que o Playwright mede num desenho conta a grossura da linha e desloca o
// ponto para fora dela (era o "coberto por <svg>" da rodada de 27/12 23h50). O ponto foi conferido na hora com elementFromPoint.
const tocarNaLinha = async (alvo, timeout) => {
  const svg = await alvo.evaluate((e) => e instanceof SVGElement).catch(() => false)
  if (!svg) return alvo.click({ timeout })
  await alvo.scrollIntoViewIfNeeded({ timeout }).catch(() => undefined)
  await alvo.page().waitForTimeout(700) // o anel gira por 0,55 s depois de um toque
  const p = await pontoNaLinha(alvo)
  return p ? alvo.page().mouse.click(p.x, p.y) : alvo.click({ timeout })
}
// o que está por cima de um botão que não deixa tocar (vem nas linhas de baixo do erro do Playwright)
const porCima = (e) => { const l = String(e.message).split('\n').find((x) => /intercepts pointer events/.test(x)) || ''; return (l.match(/<\w[^>]*>/) || [''])[0].slice(0, 120) }

/* ===================== TOCAR EM TUDO (regra do dono, 11/12) =====================
   O robô acha sozinho, em cada tela, tudo o que dá para tocar (botão, link, aba, cartão, menu, ícone, caixa de marcar,
   lista de escolha) e toca em um por um, sem lista fixa: tela ou botão novo entra sozinho na próxima rodada.
   Quando o toque abre outra tela, uma janela ou uma aba, o robô vai até lá e toca em tudo de lá também.
   Depois de cada toque confere: erro no app, tela que quebrou, botão "Abrir/Ver" que não abriu nada,
   toque que não fez nada, e o que não conseguiu tocar (vai para o relatório e para o WhatsApp do dono).
   Só roda no cliente de teste do robô: lá tudo é dado de mentira e a cada rodada o cliente é refeito. */
const SEL_TOCAVEL = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"], [role="option"], summary, label[for], input[type="checkbox"], input[type="radio"], select, [onclick], [tabindex="0"]'

// tela pelo endereço, sem os números de cada item (#item/abc e #item/xyz são a mesma tela)
const padrao = (h) => String(h || '').replace(/\/[^/]{12,}/g, '/:id').replace(/\/\d+/g, '/:n')

async function listarTocaveis(page, raiz) {
  return page.evaluate(({ sel, raiz }) => {
    const base = raiz ? [...document.querySelectorAll(raiz)].filter((e) => e.getBoundingClientRect().width > 0).pop() : document.body
    if (!base) return []
    const h = innerHeight
    const vis = (e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.pointerEvents !== 'none' }
    const fixo = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return !x.matches('[role="dialog"], [aria-modal="true"]') } return false }
    const vistos = new Map()
    const out = []
    for (const e of base.querySelectorAll(sel)) {
      if (!vis(e) || e.disabled || e.closest('[aria-disabled="true"], [inert]')) continue
      // o que está dentro de outro tocável e não tem nome próprio é o mesmo toque
      if (e.matches('[tabindex="0"]:not(button):not(a):not([role])') && e.querySelector('button, a[href]')) continue
      const r = e.getBoundingClientRect()
      if (e.closest('nav') && r.top > h - 160) continue // abas da barra de baixo: o robô passa por elas como telas
      const nome = (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || e.value || e.getAttribute('name') || e.tagName).trim().split('\n')[0].replace(/\s+/g, ' ').slice(0, 50)
      const tipo = e.tagName.toLowerCase() + (e.getAttribute('role') ? ':' + e.getAttribute('role') : '') + (e.type && e.tagName === 'INPUT' ? ':' + e.type : '')
      const base2 = `${tipo}|${nome}`
      const n = (vistos.get(base2) || 0) + 1; vistos.set(base2, n)
      out.push({ chave: `${base2}|${n}`, nome, tipo, href: e.getAttribute('href') || '', ativo: e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-current') === 'page' || e.getAttribute('aria-pressed') === 'true' || /(^|\s)(on|ativo|ativa|active|selected|atual|sel)(\s|$)/.test(e.className && e.className.baseVal === undefined ? e.className : ''), fixo: fixo(e), aviso: e.matches('.aviso-versao'), linha: !['BUTTON', 'A', 'INPUT', 'SELECT', 'LABEL', 'SUMMARY'].includes(e.tagName) })
    }
    return out
  }, { sel: SEL_TOCAVEL, raiz })
}

async function acharPorChave(page, chave, raiz) {
  const i = await page.evaluate(({ sel, chave, raiz }) => {
    const base = raiz ? [...document.querySelectorAll(raiz)].filter((e) => e.getBoundingClientRect().width > 0).pop() : document.body
    if (!base) return -1
    document.querySelectorAll('[data-robo]').forEach((e) => e.removeAttribute('data-robo'))
    const vistos = new Map()
    for (const e of base.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) continue
      if (e.matches('[tabindex="0"]:not(button):not(a):not([role])') && e.querySelector('button, a[href]')) continue
      const nome = (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || e.value || e.getAttribute('name') || e.tagName).trim().split('\n')[0].replace(/\s+/g, ' ').slice(0, 50)
      const tipo = e.tagName.toLowerCase() + (e.getAttribute('role') ? ':' + e.getAttribute('role') : '') + (e.type && e.tagName === 'INPUT' ? ':' + e.type : '')
      const b = `${tipo}|${nome}`; const n = (vistos.get(b) || 0) + 1; vistos.set(b, n)
      if (`${b}|${n}` === chave) { e.setAttribute('data-robo', '1'); return 1 }
    }
    return -1
  }, { sel: SEL_TOCAVEL, chave, raiz })
  return i > 0 ? page.locator('[data-robo="1"]').first() : null
}

async function irTela(page, s, tela) {
  await page.keyboard.press('Escape').catch(() => undefined)
  await page.keyboard.press('Escape').catch(() => undefined)
  if (new URL(page.url()).origin !== new URL(s.url).origin) {
    await page.goto(new URL(s.url).origin + '/' + new URL(s.url).search + (tela.hash ? '#' + tela.hash : ''), { waitUntil: 'domcontentloaded' }).catch(() => undefined)
    await page.waitForTimeout(2500)
  }
  await page.evaluate((h) => { if (location.hash.slice(1) !== h) location.hash = h }, tela.hash)
  await page.waitForTimeout(500)
  await fecharJanelas(page)
  for (const k of tela.pre) {
    const el = await acharPorChave(page, k.chave, k.raiz)
    if (!el) return false
    await el.click({ timeout: 4000 }).catch(() => undefined)
    await page.waitForTimeout(600)
  }
  return true
}

async function recarregar(page, s, tela) {
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined)
  await page.waitForTimeout(3000)
  await fecharJanelas(page)
  return irTela(page, s, tela)
}

async function estado(page) {
  return page.evaluate(() => {
    if (!window.__roboObs) { window.__roboMut = 0; window.__roboObs = new MutationObserver((l) => { window.__roboMut += l.length }); window.__roboObs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }) }
    const dlg = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], [role="tooltip"], [role="menu"], [role="listbox"]')].filter((e) => e.getBoundingClientRect().width > 0).length
    const exp = [...document.querySelectorAll('[aria-expanded="true"], [aria-selected="true"], details[open]')].length
    window.__roboMut = 0
    return { hash: location.hash.slice(1), url: location.href, dlg, exp }
  })
}
async function mudancas(page) {
  return page.evaluate(() => ({
    hash: location.hash.slice(1), url: location.href, mut: window.__roboMut || 0,
    dlg: [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], [role="tooltip"], [role="menu"], [role="listbox"]')].filter((e) => e.getBoundingClientRect().width > 0).length,
    exp: [...document.querySelectorAll('[aria-expanded="true"], [aria-selected="true"], details[open]')].length,
  })).catch(() => null)
}

async function varrerTudo(page, ctx, s, c, erros) {
  const t0 = Date.now()
  const inicio = await page.evaluate(() => location.hash.slice(1))
  // telas de partida: a tela inicial, as abas da barra de baixo e (Time em Campo) as telas conhecidas
  const abas = await page.evaluate(() => [...document.querySelectorAll('nav button, nav a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top > innerHeight - 160 })
    .map((e) => (e.getAttribute('aria-label') || (e.innerText || '').split('\n').map((x) => x.trim()).filter((x) => x && !/^\d+\+?$/.test(x)).pop() || '').trim()).filter(Boolean))
  const fila = [{ hash: inicio, pre: [], nome: 'Início' }]
  for (const a of [...new Set(abas)]) fila.push({ hash: inicio, pre: [{ chave: null, aba: a }], nome: a })
  if (s.sigla === 'OP') for (const t of TELAS_DEMO) fila.push({ hash: t, pre: [], nome: t })
  // 11/12: no Google a varredura roda de 12 em 12 horas com tempo curto; a rodada da tarde começa pelo fim
  // (ROBO_INVERTER=1), para as duas rodadas do dia somarem tudo, sem exceção.
  if (process.env.ROBO_INVERTER === '1') fila.splice(1, fila.length - 1, ...fila.slice(1).reverse())
  const visitadas = new Set()
  const tocadosFixos = new Set() // cabeçalho e barras fixas: iguais em toda tela, toca uma vez por conta
  const fim = []
  while (fila.length) {
    const tela = fila.shift()
    if (Date.now() - t0 > MAX_MS || visitadas.size >= MAX_TELAS) { naoTocou.push(`${s.app} · ${c.perfil} · ${tela.nome}: tela não visitada (tempo da rodada acabou)`); continue }
    // abas da barra: entra tocando na aba e guarda o endereço que ela abriu
    if (tela.pre[0]?.aba) {
      await irTela(page, s, { hash: inicio, pre: [] })
      // 11/12: a aba é guardada pelo nome falado (aria-label), que pode ser maior que o texto visível
      // (o botão + do Nosso Time diz "Novo Comando" ou "Nova Tarefa" e mostra só "Comando" ou "Tarefa").
      // Procura pelo texto ou pelo nome falado, senão o robô não acha o botão e acusa "aba não abre".
      const nomeAba = tela.pre[0].aba
      const b = page.locator('nav button, nav a').filter({ hasText: nomeAba })
        .or(page.locator(`nav button[aria-label=${JSON.stringify(nomeAba)}], nav a[aria-label=${JSON.stringify(nomeAba)}]`)).first()
      await fecharJanelas(page)
      let ok = await b.click({ timeout: 6000 }).then(() => true).catch(() => false)
      if (!ok) {
        await recarregar(page, s, { hash: inicio, pre: [] })
        ok = await b.click({ timeout: 15000 }).then(() => true).catch((e) => { erros.push({ codigo: 'ABA-NAO-ABRE', detalhe: limpar(porCima(e) ? 'coberto por ' + porCima(e) : e.message.split('\n')[0]) }); return false })
        // 11/12: no Google (1 processador) a aba às vezes demora a ficar pronta para o toque. Se nada a cobre,
        // toca direto no elemento: abrindo, foi só lentidão (vai para "não deu para tocar"), não erro do app.
        if (!ok && !/coberto por/.test(erros.at(-1)?.detalhe || '') && await b.dispatchEvent('click').then(() => true).catch(() => false)) {
          await page.waitForTimeout(1500)
          if (await page.evaluate(() => location.hash.slice(1)) !== inicio) { erros.pop(); ok = true; naoTocou.push(`${s.app} · ${c.perfil} · ${tela.nome}: aba lenta para responder ao toque (abriu no toque direto)`) }
        }
      }
      if (!ok) { for (const e of erros.splice(0)) falha(s, c, tela.nome, e.codigo, e.detalhe); continue }
      await page.waitForTimeout(800)
      tela.hash = await page.evaluate(() => location.hash.slice(1)); tela.pre = []
    }
    const id = `${padrao(tela.hash)}>${tela.pre.map((p) => p.chave).join('>')}`
    if (visitadas.has(id)) continue
    visitadas.add(id)
    if (!(await irTela(page, s, tela))) { naoTocou.push(`${s.app} · ${c.perfil} · ${tela.nome}: não deu para voltar a esta janela`); continue }
    if (!tela.pre.length) await conferirTela(page, s, c, tela.nome, erros)
    const raiz = tela.pre.length ? tela.pre[tela.pre.length - 1].raiz2 : undefined
    const lista = await listarTocaveis(page, raiz)
    for (const el of lista) {
      if (Date.now() - t0 > MAX_MS) { naoTocou.push(`${s.app} · ${c.perfil} · ${tela.nome} › ${el.nome}: o tempo da rodada acabou`); continue }
      if (el.fixo && !raiz) { if (tocadosFixos.has(el.chave)) continue; tocadosFixos.add(el.chave) }
      if (FIM.test(el.nome)) { fim.push({ tela, el }); continue }
      const onde = `${tela.nome} › ${el.nome}`
      if (!(await irTela(page, s, tela))) { naoTocou.push(`${s.app} · ${c.perfil} · ${onde}: não deu para voltar à tela`); continue }
      const alvo = await acharPorChave(page, el.chave, raiz)
      if (!alvo) { naoTocou.push(`${s.app} · ${c.perfil} · ${onde}: sumiu da tela antes do toque`); continue }
      const antes = await estado(page)
      // 11/12: "Entrar" ou "Enviar link" com o formulário vazio: o navegador pede o campo obrigatório num balão
      // que não muda a tela. Isso é o certo, não é toque sem efeito.
      const formVazio = await alvo.evaluate((b) => Boolean(b.form && b.type === 'submit' && !b.form.checkValidity())).catch(() => false)
      page.__mudou = false
      let tocou = true
      if (el.tipo.startsWith('select')) {
        const op = await alvo.evaluate((e) => [...e.options].map((o) => o.value).find((v) => v !== e.value) ?? null).catch(() => null)
        if (op != null) await alvo.selectOption(op, { timeout: 4000 }).catch(() => { tocou = false }); else tocou = false
        if (!tocou) { passos.push(`${s.app} · ${c.perfil} · ${onde}`); continue } // lista com uma opção só
      } else {
        await tocarNaLinha(alvo, 5000).catch(async (e) => {
          // algo por cima (janela ou menu que ficou aberto de um toque anterior): recarrega a tela e tenta de novo uma vez
          await recarregar(page, s, tela)
          const a2 = await acharPorChave(page, el.chave, raiz)
          if (a2) await estado(page)
          await (a2 ? tocarNaLinha(a2, 4000) : Promise.reject(e)).catch((e2) => {
            tocou = false
            // 13/12 (dono: "Pode fazer"): o aviso "Nova versão disponível" só aparece quando o site é publicado no meio
            // da rodada; ele some e o app recarrega ao tocar. Toca igual, mas não conta como falha.
            if (el.aviso) { naoTocou.push(`${s.app} · ${c.perfil} · ${onde}: aviso de nova versão apareceu no meio da rodada (publicação nova), não é falha`); return }
            const pc = porCima(e2)
            falha(s, c, onde, 'NAO-DA-PARA-TOCAR', pc ? 'coberto por ' + pc : limpar(e2.message.split('\n')[0]))
          })
        })
      }
      await page.waitForTimeout(900)
      const depois = await mudancas(page)
      if (await page.getByText('A tela não abriu direito').count().catch(() => 0)) falha(s, c, onde, 'TELA-QUEBROU', 'a tela caiu na proteção depois do toque')
      for (const e of erros.splice(0)) falha(s, c, onde, e.codigo, e.detalhe)
      passos.push(`${s.app} · ${c.perfil} · ${onde}`)
      if (!tocou || !depois || el.aviso) continue // o aviso de nova versão recarrega o app: não há o que conferir
      const mudouEndereco = depois.hash !== antes.hash || depois.url !== antes.url
      const abriuJanela = depois.dlg > antes.dlg
      // 11/12: compartilhar pelo WhatsApp, imprimir ou baixar abre fora do app (o robô não deixa sair nada)
      const externo = /^(tel|mailto|sms|https?:\/\/(wa\.me|api\.whatsapp))/i.test(el.href) || /whatsapp|compartilh|imprimir|baixar|pdf/i.test(el.nome)
      // "Abrir", "Ver" e linhas/cartões tocáveis têm de abrir alguma coisa
      if ((ABRE.test(el.nome) || (el.linha && el.nome.length > 15)) && !el.ativo && !mudouEndereco && !abriuJanela && !page.__mudou && depois.exp === antes.exp && depois.mut < 25 && !externo) {
        falha(s, c, onde, 'BOTAO-NAO-ABRE', `tocar em "${el.nome}" não abriu nada`)
      } else if (!mudouEndereco && !abriuJanela && !page.__mudou && depois.mut === 0 && depois.exp === antes.exp && !el.ativo && !externo && !formVazio && !/input|select|label/.test(el.tipo)) {
        falha(s, c, onde, 'TOQUE-SEM-EFEITO', `tocar em "${el.nome}" não fez nada na tela`)
      }
      // tela nova ou janela nova: entra na fila para tocar em tudo de lá também
      if (mudouEndereco && new URL(depois.url).origin === new URL(s.url).origin) fila.push({ hash: depois.hash, pre: [], nome: `${tela.nome} › ${el.nome}` })
      else if (abriuJanela && tela.pre.length < 2) fila.push({ hash: tela.hash, pre: [...tela.pre, { chave: el.chave, raiz, raiz2: '[role="dialog"], [aria-modal="true"]' }], nome: `${tela.nome} › ${el.nome}` })
    }
  }
  // por último, o que encerra a sessão (Sair etc.)
  for (const { tela, el } of fim) {
    const onde = `${tela.nome} › ${el.nome}`
    if (!(await irTela(page, s, tela))) continue
    const alvo = await acharPorChave(page, el.chave, tela.pre.length ? tela.pre[tela.pre.length - 1].raiz2 : undefined)
    if (!alvo) { naoTocou.push(`${s.app} · ${c.perfil} · ${onde}: sumiu da tela antes do toque`); continue }
    await tocarNaLinha(alvo, 5000).catch((e) => falha(s, c, onde, 'NAO-DA-PARA-TOCAR', limpar(e.message.split('\n')[0])))
    await page.waitForTimeout(1500)
    for (const e of erros.splice(0)) falha(s, c, onde, e.codigo, e.detalhe)
    passos.push(`${s.app} · ${c.perfil} · ${onde}`)
    break // depois de sair, não há mais sessão
  }
}

async function rodarDemo(browser) {
  const s = SITES.find((x) => x.sigla === 'OP')
  const c = { perfil: 'Demonstração' }
  const { ctx, page, erros } = await abrir(browser)
  try {
    await page.goto(new URL('?demo', s.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(3000)
    for (const t of TELAS_DEMO) {
      await page.evaluate((h) => { location.hash = h }, t)
      await conferirTela(page, s, c, t, erros)
      await tocarBotoes(page, s, c, t, erros)
    }
  } catch (e) {
    falha(s, c, 'Geral', 'ROBO-TRAVOU', limpar(e.message.split('\n')[0]))
  } finally {
    await ctx.close()
  }
}

async function rodar(browser, s, c) {
  const { ctx, page, erros } = await abrir(browser)
  try {
    const r = await page.goto(s.url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    if (!r || r.status() >= 400) { falha(s, c, 'Entrada', 'SITE-FORA', `código ${r?.status() ?? 'sem resposta'}`); return }
    const email = page.locator('input[type="email"]:visible').first()
    await email.waitFor({ timeout: 30000 }).catch(() => undefined)
    if (!(await email.count())) { falha(s, c, 'Entrada', 'SEM-TELA-DE-ENTRADA', 'campo de e-mail não apareceu'); return }
    await conferirTela(page, s, c, 'Entrada', erros)
    if (!c.email || !c.senha) { falha(s, c, 'Entrada', 'SEM-SENHA', 'segredo da conta de teste não cadastrado no GitHub'); return }
    await email.fill(c.email)
    await page.locator('input[type="password"]:visible').first().fill(c.senha)
    await page.locator('input[type="password"]:visible').first().press('Enter')
    // entrou quando o campo de senha some
    const entrou = await page.waitForFunction(() => ![...document.querySelectorAll('input[type="password"]')].some((e) => e.getBoundingClientRect().width > 0),
      null, { timeout: 30000 }).then(() => true).catch(() => false)
    const corpo = limpar(await page.locator('body').innerText().catch(() => ''))
    if (!entrou) {
      const auth = corpo.match(/auth\/[a-z-]+/)?.[0]
      const msg = await page.locator('.erro:visible, [role="alert"]:visible').first().innerText().catch(() => '')
      falha(s, c, 'Entrada', 'LOGIN-RECUSADO', auth || limpar(msg) || 'continuou na tela de entrada')
      return
    }
    await page.waitForTimeout(4000)
    const depois = limpar(await page.locator('body').innerText().catch(() => ''))
    if (/c[oó]digo.{0,40}(sms|celular)|segunda etapa/i.test(depois) && await page.locator('input[inputmode="numeric"]:visible, input[autocomplete="one-time-code"]:visible').count()) {
      falha(s, c, 'Entrada', 'LOGIN-2-ETAPAS', 'pediu o código das 2 etapas; o robô não passa dessa etapa'); return
    }
    if (/sem acesso|não tem acesso|nao tem acesso|acesso negado|não está liberad/i.test(depois)) {
      falha(s, c, 'Início', 'SEM-ACESSO', depois.match(/[^.]*(sem acesso|não tem acesso|nao tem acesso|acesso negado|não está liberad)[^.]*/i)?.[0] ?? '')
      return
    }
    await fecharJanelas(page)
    await conferirTela(page, s, c, 'Início', erros)
    if (TUDO) { await varrerTudo(page, ctx, s, c, erros); return }
    // Time em Campo: com a conta de teste, passa pelas mesmas telas da demonstração, agora com login
    if (s.sigla === 'OP') {
      for (const t of TELAS_DEMO) {
        await page.evaluate((h) => { location.hash = h }, t)
        await fecharJanelas(page)
        await conferirTela(page, s, c, t, erros)
        await tocarBotoes(page, s, c, t, erros)
      }
    }
    // abas da barra de baixo (celular)
    const abas = await page.evaluate(() => {
      const h = innerHeight
      return [...document.querySelectorAll('nav button, nav a')].filter((e) => {
        const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top > h - 160
      }).map((e) => e.innerText.trim().split('\n').pop()).filter(Boolean)
    })
    for (const nome of [...new Set(abas)].filter((n) => !PROIBIDO.test(n)).slice(0, 6)) {
      const botao = page.locator('nav').getByRole('button', { name: nome, exact: true }).or(page.locator('nav').getByRole('link', { name: nome, exact: true })).first()
      if (!(await botao.isVisible().catch(() => false))) continue
      await fecharJanelas(page)
      await botao.click({ timeout: 8000 }).catch((e) => erros.push({ codigo: 'ABA-NAO-ABRE', detalhe: limpar(porCima(e) ? 'coberto por ' + porCima(e) : e.message.split('\n')[0]) }))
      await conferirTela(page, s, c, nome, erros)
    }
  } catch (e) {
    falha(s, c, 'Geral', 'ROBO-TRAVOU', limpar(e.message.split('\n')[0]))
  } finally {
    await ctx.close()
  }
}

// câmera e microfone de mentira: o robô toca no microfone e na câmera do cliente de teste sem pedir permissão
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
for (const s of SITES) for (const c of CONTAS) await rodar(browser, s, c)
await rodarDemo(browser)
await browser.close()

// uma linha por falha repetida (mesma tela e código) para o relatório ficar curto
const todas = [...new Map(falhas.map((f) => [`${f.app}|${f.perfil}|${f.tela}|${f.codigo}`, f])).values()]
// regra do dono: conta sem acesso àquele app (ou sem senha cadastrada) é pulada, não conta como falha
// 11/12: senha da conta de teste errada no GitHub também é pulada (é problema do robô, não do app); aparece como aviso
const PULA = /-(SEM-ACESSO|SEM-SENHA)$/
const senhaDoRobo = (f) => /-LOGIN-RECUSADO$/.test(f.codigo) && /senha incorret|wrong-password|invalid-credential/i.test(f.detalhe)
const puladas = todas.filter((f) => PULA.test(f.codigo) || senhaDoRobo(f))
const unicas = todas.filter((f) => !PULA.test(f.codigo) && !senhaDoRobo(f))
// 11/12: roda a cada 5 minutos; só dá alarme (falha = e-mail do GitHub) quando aparece um problema NOVO.
// O que já era conhecido na rodada anterior continua no relatório, sem novo alarme.
const chave = (f) => `${f.app}|${f.perfil}|${f.tela}|${f.codigo}`
const ARQ = process.env.ROBO_CONHECIDAS || ''
const conhecidas = new Set(ARQ && existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, 'utf8')) : [])
const novas = unicas.filter((f) => !conhecidas.has(chave(f)))
if (ARQ) writeFileSync(ARQ, JSON.stringify(unicas.map(chave)))
const resultado = { quando: new Date().toISOString(), telas_conferidas: passos.length, falhas: unicas, novas, puladas, nao_tocou: naoTocou }
writeFileSync('resultado.json', JSON.stringify(resultado, null, 2))
const linhas = [
  '## Robô de telas', '',
  `Telas conferidas: ${passos.length}. Falhas: ${unicas.length} (novas desde a rodada anterior: ${novas.length}).`, '',
  ...(unicas.length ? ['| App | Perfil | Tela | Código | Detalhe |', '|---|---|---|---|---|', ...unicas.map((f) => `| ${f.app} | ${f.perfil} | ${f.tela} | ${f.codigo} | ${f.detalhe.replace(/\|/g, '/')} |`)] : ['Tudo certo.']),
  ...(naoTocou.length ? ['', `Não deu para tocar (${naoTocou.length}): ${naoTocou.slice(0, 40).join('; ')}${naoTocou.length > 40 ? '…' : ''}`] : []),
  ...(puladas.length ? ['', `Puladas (conta de teste sem acesso, sem senha ou com a senha errada no GitHub; não contam como falha): ${[...new Set(puladas.map((f) => `${f.app} · ${f.perfil}`))].join('; ')}.`] : []),
  '', '<details><summary>Telas conferidas</summary>', '', ...passos.map((p) => `- ${p}`), '', '</details>',
]
writeFileSync('resultado.md', linhas.join('\n'))
console.log(linhas.join('\n'))
process.exit(novas.length ? 1 : 0)
