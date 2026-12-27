// Trava do termo de uso (dono 27/12 17h52: "cada alteração no app se atualiza tudo tbm").
// Barra a publicação quando entra no código uma permissão do aparelho, um serviço de fora, um dado guardado, uma tela ou uma função
// do servidor que o termo de uso ainda não conta. Também barra quando o texto do termo muda sem versão nova (o aceite de
// novo só é pedido em mudança importante: dono 27/12 17h44), quando o termo fala em "IA" e, nos apps que guardam cópia, quando a cópia ficou para trás.
//
// O mesmo arquivo roda nos três apps; o que muda de um para o outro fica em termo-cobertura.json, na raiz de cada um.
// Uso: node scripts/trava-termo.mjs            (confere; sai com erro se algo faltar)
//      node scripts/trava-termo.mjs --registrar (depois de subir a versão do termo: guarda a impressão do texto novo)
//
// O que fazer quando ela barrar:
//  1. Conte no termo (src/termo/termo.json, no nossotime) o que entrou: a função, o dado, a permissão ou o serviço.
//  2. Suba "versao" no termo (1.0 → 1.1). Se a mudança é importante (dado guardado, permissão do aparelho
//     ou quem vê), ponha a mesma versão em "aceite_desde": todos aceitam de novo. Se não é, deixe "aceite_desde" como está.
//  3. Ponha o item novo em termo-cobertura.json, dizendo em qual parte do termo ele está.
//  4. Rode com --registrar e, nos outros dois apps, copie src/termo/ do nossotime.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = new URL('..', import.meta.url).pathname
const ler = (c) => readFileSync(join(RAIZ, c), 'utf8')
const COB = 'termo-cobertura.json'
const cob = JSON.parse(ler(COB))
const termoTxt = ler('src/termo/termo.json'), termo = JSON.parse(termoTxt)
const impressao = (t) => createHash('sha256').update(t.replace(/\r\n/g, '\n')).digest('hex')
const falhas = []
// o que é importante e dá para ver sozinho: permissões do aparelho, dados guardados e serviços que recebem dados. "Quem vê" só quem escreve sabe.
const importante = () => [
  ...Object.entries(termo.permissoes).flatMap(([k, p]) => p.apps.map((a) => `permissão ${k} no ${a}`)),
  ...Object.keys(cob.dados?.nos ?? {}).map((k) => `dado ${k}`),
  ...Object.entries(cob.servicos).filter(([, s]) => typeof s === 'object').map(([k]) => `serviço ${k}`),
].sort()
const falha = (s) => falhas.push(s)
/** Itens importantes que entraram sem pedir o aceite de novo. sem_novo_aceite: { "item": "motivo" } dispensa (ex.: dado que não é de pessoa). */
const novosSemAceite = () => {
  if (!cob.aceite_importante) return []
  const novos = importante().filter((x) => !cob.aceite_importante.includes(x) && !cob.sem_novo_aceite?.[x])
  return termo.aceite_desde === termo.versao ? [] : novos
}

if (process.argv.includes('--registrar')) {
  // só registra o que é importante depois de o aceite novo estar pedido (ou dispensado com motivo)
  if (!cob.original && !novosSemAceite().length) cob.aceite_importante = importante()
  cob.termo_versao = termo.versao; cob.termo_hash = impressao(termoTxt)
  writeFileSync(join(RAIZ, COB), JSON.stringify(cob, null, 2) + '\n')
  console.log(`termo-cobertura.json: versão ${termo.versao} registrada.`)
  process.exit(0)
}

/* 1. o texto */
const secoes = [...termo.termo, ...termo.privacidade]
const idSecao = new Set(secoes.map((s) => s.id).concat('regras'))
const textoSecao = (id) => (id === 'regras' ? termo.regras.join(' ') : (secoes.find((s) => s.id === id)?.blocos ?? []).join(' ')).replace(/\*\*/g, '')
const tudo = JSON.stringify(termo)
if (/\bIA\b|\bI\.A\.|intelig[eê]ncia artificial/i.test(tudo)) falha('O termo fala em "IA". O dono não quer: diga "análise automática do Nosso Time".')
if (impressao(termoTxt) !== cob.termo_hash) {
  if (termo.versao === cob.termo_versao) falha(`O texto do termo mudou e a versão continua ${termo.versao}. Suba a versão em src/termo/termo.json e rode com --registrar.`)
  else falha(`Termo na versão ${termo.versao}, mas ${COB} está na ${cob.termo_versao}. Rode: node scripts/trava-termo.mjs --registrar`)
}
for (const [k, p] of Object.entries(termo.permissoes)) if (!p.nome || !p.para || !p.quando || !Array.isArray(p.apps)) falha(`Permissão "${k}" sem nome, para quê, quando ou apps no termo.`)
// as perguntas do Timi: cada uma tem que responder ao próprio exemplo
const base = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!.,;:"]+/g, ' ').replace(/\s+/g, ' ').trim()
for (const p of termo.perguntas ?? []) {
  let re; try { re = new RegExp(p.se) } catch { falha(`Pergunta do Timi com regra quebrada: ${p.se}`); continue }
  for (const ex of p.exemplos ?? []) if (!re.test(base(ex))) falha(`O Timi não reconhece "${ex}" (termo.json > perguntas).`); else if (termo.perguntas.find((x) => { try { return new RegExp(x.se).test(base(ex)) } catch { return false } }) !== p) falha(`"${ex}" cai na resposta de outra pergunta do Timi: ponha a mais geral depois (termo.json > perguntas).`)
  if (!(p.exemplos ?? []).length) falha(`Pergunta do Timi sem exemplo: ${p.se}`)
}

/* 1b. o Timi sabe o termo de cor (dono 27/12 19h04): cada parte é achada pelo próprio título, e as perguntas prontas respondem */
if (cob.timi) {
  const { buscarNoTermo } = await import(join(RAIZ, 'src/termo/termo-app.ts'))
  for (const s of secoes) { const r = buscarNoTermo(`O que diz o termo sobre ${s.titulo.toLowerCase()}?`); if (!r || (r.parte && r.parte !== s.titulo)) falha(`O Timi não acha a parte "${s.titulo}" do termo (achou ${r?.parte || 'nada'}).`) }
  for (const p of termo.perguntas) for (const ex of p.exemplos ?? []) if (!buscarNoTermo(ex)) falha(`O Timi não responde "${ex}".`)
  if (buscarNoTermo('manda o relatório para o Carlos amanhã')) falha('O Timi responde pelo termo a um pedido de trabalho.')
}
/* 1c. o que o termo promete sobre o chat no Entrar como vale nas regras do banco e dos arquivos */
if (cob.espelho_fecha) {
  const r = ler(cob.espelho_fecha.banco), st = ler(cob.espelho_fecha.arquivos)
  for (const k of cob.espelho_fecha.nos) { const m = new RegExp(`"${k}": \\{[^]*?"\\.read": "([^"]*)"`).exec(r); if (!m || !m[1].includes('auth.token.espelho == null')) falha(`O termo diz que no Entrar como ${k} fica fechado, mas a regra do banco deixa ler.`) }
  if (!/chats\/\{par\}\/\{arquivo\}[^}]*allow get:[^;]*espelho/.test(st)) falha('O termo diz que no Entrar como os anexos do chat ficam fechados, mas a regra dos arquivos deixa abrir.')
}

/* 1d. o aceite de novo só em mudança importante (dono 27/12 17h44), e nunca de novo por causa de internet lenta */
{
  const num = (v) => /^\d+\.\d+$/.test(v ?? '') ? v.split('.').map(Number) : null, d = num(termo.aceite_desde), v = num(termo.versao)
  if (!d || !v || d[0] > v[0] || (d[0] === v[0] && d[1] > v[1])) falha(`"aceite_desde" (${termo.aceite_desde}) tem que ser uma versão até a atual (${termo.versao}).`)
  if (!cob.original) {
    if (!Array.isArray(cob.aceite_importante)) falha(`${COB} sem "aceite_importante". Rode com --registrar.`)
    const novos = novosSemAceite()
    if (novos.length) falha(`Mudança importante sem pedir o aceite de novo: ${novos.join(', ')}. Ponha "aceite_desde": "${termo.versao}" no termo, ou o motivo de não precisar em ${COB} > sem_novo_aceite, e rode com --registrar.`)
    else if (importante().some((x) => !cob.aceite_importante?.includes(x))) falha(`Item importante novo ainda não registrado. Rode com --registrar.`)
  }
  // o app de verdade, com um banco de mentira: se ele tentar mostrar o termo, a tela (que aqui não existe) dá erro
  const mod = await import(join(RAIZ, 'src/termo/termo-app.ts'))
  const guarda = new Map(), antes = { fetch: globalThis.fetch, ls: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), loc: Object.getOwnPropertyDescriptor(globalThis, 'location') }
  globalThis.fetch = async () => { throw new Error('sem internet') }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => guarda.get(k) ?? null, setItem: (k, x) => guarda.set(k, x), removeItem: (k) => guarda.delete(k) } })
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '', hash: '' } })
  const pede = async (banco, local) => {
    guarda.clear(); if (local) guarda.set('termo-aceito-u', local)
    let mostrou = false
    Object.defineProperty(globalThis, 'document', { configurable: true, get() { mostrou = true; throw new Error('tela') } })
    try { await mod.exigirAceite({ app: cob.app, uid: 'u', espelho: false, sair() {}, gravar: async () => {}, ler: async () => { if (banco === 'falhou') throw new Error('prazo'); return banco } }) } catch { /* mostrou a tela */ }
    delete globalThis.document
    return mostrou
  }
  const ac = (...l) => Object.fromEntries(l.map((x) => ['v' + x.replace('.', '_'), { versao: x, app: cob.app, aparelho: 'celular', leu_tudo: true }]))
  const velha = '0.9'
  for (const [nome, banco, local, espera] of [
    ['quem nunca aceitou', null, null, true], ['quem só aceitou antes da última mudança importante', ac(velha), velha, true],
    ['quem aceitou a última mudança importante', ac(termo.aceite_desde), null, false], ['quem aceitou a versão atual', ac(velha, termo.versao), null, false],
    ['quem já aceitou, com a internet lenta', 'falhou', termo.aceite_desde, false], ['aparelho novo sem conseguir ler', 'falhou', null, true],
  ]) if (await pede(banco, local) !== espera) falha(`Aceite do termo: ${nome} ${espera ? 'deveria ver o pedido e não viu' : 'viu o pedido de novo sem precisar'} (src/termo/termo-app.ts).`)
  globalThis.fetch = antes.fetch
  for (const [k, d] of [['localStorage', antes.ls], ['location', antes.loc]]) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]
}

/* 2. o código */
const arquivos = []
const andar = (c) => {
  const p = join(RAIZ, c); if (!existsSync(p)) return
  if (statSync(p).isFile()) { arquivos.push(c); return }
  for (const n of readdirSync(p)) { if (/^(node_modules|dist|\.git|\.cache)$/.test(n)) continue; andar(join(c, n)) }
}
for (const c of cob.pastas) andar(c)
const fontes = arquivos.filter((c) => /\.(tsx?|jsx?|mjs|cjs|html|sh|ps1|py)$/.test(c) && !/termo-cobertura|trava-termo/.test(c))
const conteudo = new Map(fontes.map((c) => [c, ler(c)]))

// permissões e recursos do aparelho
const RECURSOS = {
  microfone: /getUserMedia|MediaRecorder/, camera: /video\s*:\s*(?:true|\{)|capture=|facingMode/, tela: /getDisplayMedia/, localizacao: /geolocation\.(?:get|watch)/,
  notificacoes: /Notification\.requestPermission|pushManager\.subscribe|['"]firebase\/messaging['"]/, ditado: /SpeechRecognition/,
  vibracao: /navigator\.vibrate/, tela_acesa: /wakeLock/, area_transferencia: /navigator\.clipboard|execCommand\(\s*['"]copy/, compartilhar: /navigator\.share\b/,
  instalar: /beforeinstallprompt|serviceWorker\.register/,
  sensores: /DeviceMotion|DeviceOrientation|Accelerometer|Gyroscope|AmbientLightSensor/, contatos: /navigator\.contacts/, bluetooth: /navigator\.bluetooth/,
  usb: /navigator\.(?:usb|serial|hid)\b/, nfc: /NDEFReader/, arquivos_do_aparelho: /showOpenFilePicker|showDirectoryPicker/, telas_extras: /getScreenDetails/,
  midi: /requestMIDIAccess/, biometria: /navigator\.credentials\.create/, sem_uso: /IdleDetector/,
}
// recursos que não pedem permissão: o termo tem que citar com estas palavras
const CITADOS = { vibracao: 'vibração', tela_acesa: 'tela acesa', area_transferencia: 'cópia de textos', compartilhar: 'menu de compartilhar', instalar: 'instalação' }
const achados = new Map()
// arquivo que só cita as funções do aparelho para outro fim (ex.: a proteção de tela embrulha as janelas para não ficar branca) fica em recursos_ignorar, com o motivo
for (const [c, t] of conteudo) { if ((!c.startsWith('src/') && !c.startsWith('public/')) || c.startsWith('src/termo/') || cob.recursos_ignorar?.[c]) continue; for (const [k, re] of Object.entries(RECURSOS)) if (re.test(t)) { if (!achados.has(k)) achados.set(k, c) } }
for (const [k, onde] of achados) {
  if (!cob.permissoes.includes(k)) { falha(`Recurso do aparelho novo no código: ${k} (${onde}). Conte no termo para que serve e ponha em ${COB} > permissoes.`); continue }
  if (CITADOS[k]) { if (!textoSecao('permissoes').toLowerCase().includes(CITADOS[k])) falha(`O termo não cita "${CITADOS[k]}" (${k}) em "O que o aparelho pede".`) }
  else if (!termo.permissoes[k]?.apps?.includes(cob.app)) falha(`O termo não diz que o ${termo.apps[cob.app]} pede ${k} (termo.json > permissoes > ${k} > apps).`)
}

// serviços de fora
const RAIZ3 = /\.(?:gov|com|org|net|leg|jus|tc|mat|edu|mp|def|ind|art|mil)\.br$/
const dominio = (h) => { const p = h.toLowerCase().replace(/\.$/, '').split('.'); return p.slice(RAIZ3.test(h) ? -3 : -2).join('.') }
const IGNORAR = new RegExp(cob.ignorar_hosts ?? '^$')
const hosts = new Map()
for (const [c, t] of conteudo) for (const m of t.matchAll(/(?:https?|wss?):\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?=[/:"'`?#\s)\\]|$)/gi)) {
  const h = m[1].toLowerCase(); if (IGNORAR.test(h)) continue
  const d = dominio(h); if (!hosts.has(d)) hosts.set(d, `${h} em ${c}`)
}
for (const [d, onde] of hosts) {
  const s = cob.servicos[d]
  if (!s) { falha(`Serviço de fora novo no código: ${d} (${onde}). Diga no termo o que vai para ele e ponha em ${COB} > servicos.`); continue }
  if (s === 'proprio' || s === 'fonte_publica') continue
  if (!idSecao.has(s.secao)) falha(`${COB} > servicos > ${d}: parte "${s.secao}" não existe no termo.`)
  else if (!textoSecao(s.secao).includes(s.nome)) falha(`O termo não cita "${s.nome}" (${d}) na parte "${s.secao}".`)
}
// pacotes que falam com serviços de fora sem endereço escrito no código (ex.: o pacote da Anthropic)
for (const pj of cob.pacotes?.arquivos ?? []) {
  const j = JSON.parse(ler(pj))
  for (const nome of Object.keys({ ...j.dependencies, ...j.optionalDependencies })) {
    const s = cob.pacotes.lista[nome]
    if (!s) falha(`Pacote novo em ${pj}: ${nome}. Se ele manda dados para fora, diga no termo para quem; ponha em ${COB} > pacotes > lista ("interno" ou o serviço).`)
    else if (s !== 'interno') { const sv = cob.servicos[s]; if (!sv || typeof sv !== 'object') falha(`${COB} > pacotes > ${nome}: serviço "${s}" não está em servicos.`) }
  }
}
if (!/fontes oficiais/.test(textoSecao('disponibilidade'))) falha('O termo não diz de onde vêm os dados públicos (parte "disponibilidade").')

// dados guardados (nós do banco)
if (cob.dados) {
  const regras = JSON.parse(ler(cob.dados.regras)).rules
  for (const caminho of cob.dados.caminhos) {
    let no = regras; for (const p of caminho ? caminho.split('/') : []) no = no?.[p]
    if (!no) { falha(`${COB} > dados > caminhos: "${caminho}" não existe nas regras do banco.`); continue }
    for (const k of Object.keys(no).filter((k) => !k.startsWith('.') && !k.startsWith('$'))) {
      const nome = caminho ? `${caminho}/${k}` : k, s = cob.dados.nos[nome]
      if (!s) falha(`Dado novo guardado no banco: ${nome}. Diga no termo o que é, quem vê e por quanto tempo, e ponha em ${COB} > dados > nos.`)
      else if (!idSecao.has(s)) falha(`${COB} > dados > nos > ${nome}: parte "${s}" não existe no termo.`)
    }
  }
}

// telas e funções do servidor
for (const [grupo, conf] of Object.entries(cob.arquivos ?? {})) {
  const re = new RegExp(conf.padrao)
  for (const c of arquivos.filter((x) => re.test(x))) {
    const s = conf.lista[c]
    if (!s) falha(`${grupo === 'telas' ? 'Tela nova' : 'Função nova do servidor'}: ${c}. Diga no termo o que ela faz (ou, se não traz função nem dado novo, ponha "revisado"), em ${COB} > arquivos > ${grupo}.`)
    else if (s !== 'revisado' && !idSecao.has(s)) falha(`${COB} > arquivos > ${grupo} > ${c}: parte "${s}" não existe no termo.`)
  }
}

/* 3. a cópia nos outros apps fica igual à do nossotime */
if (cob.original) {
  for (const f of ['src/termo/termo.json', 'src/termo/termo-app.ts']) {
    try {
      const r = await fetch(`${cob.original}/${f}?v=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error(String(r.status))
      if (impressao(await r.text()) !== impressao(ler(f))) falha(`${f} está diferente do original no nossotime. Copie de lá antes de publicar.`)
    } catch (e) { if (process.env.CI) falha(`Não deu para conferir ${f} com o original do nossotime (${e.message}).`); else console.warn(`aviso: sem internet para conferir ${f} com o nossotime`) }
  }
}

/* 4. as páginas públicas saem do termo (nossotime) */
if (cob.paginas) {
  const { gerarPaginas } = await import(join(RAIZ, cob.paginas))
  for (const [c, html] of Object.entries(gerarPaginas(termo))) if (!existsSync(join(RAIZ, c)) || ler(c) !== html) falha(`${c} está velho: rode node ${cob.paginas}`)
}

/* tela do termo não pode prender a pessoa (dono 27/12 19h24: "Ele travou o app na tela dele").
   A camada cobre a tela toda; se ela não tiver a altura da tela e os miolos não puderem encolher (min-height:0) e rolar,
   o texto não desce e o botão de aceitar fica fora da tela, em qualquer aparelho. */
{
  const app = existsSync(join(RAIZ, 'src/termo/termo-app.ts')) ? ler('src/termo/termo-app.ts') : ''
  const exige = [
    [' position:fixed;inset:0;height:100vh;height:100dvh;overflow:hidden;', null, 'a camada do termo tem que ter a altura da tela visível e não vazar dela (height:100dvh; overflow:hidden)'],
    ['.tu-corpo,.tu-ler,.tu-palco,.tu-etapa,.tu-texto-cx,.tu-trilho{min-height:0}', null, 'os miolos do termo têm que poder encolher (min-height:0)'],
    ['.tu-ler,.tu-etapa,.tu-texto-cx,.tu-trilho,.tu-a{overflow-y:auto;-webkit-overflow-scrolling:touch', null, 'o texto do termo tem que rolar no toque'],
    ['.tu-barra,.tu-rodape,.tu-chips,.tu-mini{flex:none}', null, 'a barra do aceite não pode ser espremida para fora da tela'],
  ]
  for (const [trecho, , msg] of exige) {
    if (!app.includes(trecho)) falha(`Tela do termo pode prender a pessoa: ${msg} (src/termo/termo-app.ts).`)
  }
}

if (falhas.length) {
  console.error(`\nTrava do termo de uso: ${falhas.length} problema(s). A publicação parou para o termo não ficar para trás.\n`)
  for (const f of falhas) console.error(' - ' + f)
  process.exit(1)
}
console.log(`Trava do termo de uso: tudo contado no termo (versão ${termo.versao}; ${achados.size} recursos do aparelho, ${hosts.size} serviços de fora, ${arquivos.length} arquivos olhados).`)
