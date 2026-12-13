// 11/12: travas contra erros já corrigidos. Cada uma confere que a correção continua no código; se sumir, a publicação para.
import { existsSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { levantar, coresDoCss, cauda } from './cores-fixas.mjs'
process.removeAllListeners('warning') // o aviso de "recurso experimental" do Node não é falha
// se o próprio arquivo que uma trava confere sumiu ou mudou de forma, a conferência quebra: isso também barra a publicação
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { console.error(`FALHA uma trava não conseguiu conferir (${e && e.message}): a publicação não acontece.`); process.exit(1) })

const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }

// 1) Painel no celular: os botões "Abrir" e "Ver" de "Para resolver agora" abrem a folha do item.
//    A folha (FolhaDetalhe) tem de estar na tela do celular, senão o toque não abre nada.
{
  const painel = readFileSync(new URL('../src/telas/Painel.tsx', import.meta.url), 'utf8')
  const i = painel.indexOf('if (celular) return')
  const trecho = i < 0 ? '' : painel.slice(i, i + 600)
  trava('Painel do celular abre a folha do item (Abrir/Ver)', i >= 0 && /<InicioCelular[\s\S]*?<FolhaDetalhe/.test(trecho.split('\n').slice(0, 6).join('\n')))
}

// 2) Pessoa sem nome gravado (ex.: participante só com "concluiu") não pode derrubar a tela do item.
//    As iniciais do avatar têm de aceitar nome vazio.
{
  const ui = readFileSync(new URL('../src/ui.tsx', import.meta.url), 'utf8')
  const gab = readFileSync(new URL('../src/telas/MeuGabinete.tsx', import.meta.url), 'utf8')
  const ok = (t) => /const iniciais = \(n\?: string\) => \(n \?\? ''\)\.trim\(\)/.test(t)
  trava('Avatar aceita pessoa sem nome (tela do item não quebra)', ok(ui) && ok(gab))
}

// 3) Chat: abrir uma conversa vazia gravava só "lida" e criava uma conversa sem nome, que derrubava a tela #chat.
//    Só marca lida com mensagem, a lista ignora a sobra e a busca aceita pessoa sem nome.
{
  const chat = readFileSync(new URL('../src/telas/Chat.tsx', import.meta.url), 'utf8')
  const dados = readFileSync(new URL('../src/lib/dados.ts', import.meta.url), 'utf8')
  trava('Chat não cria conversa sem nome nem quebra com ela', /if \(m\.length\) void marcarLida/.test(chat)
    && /const semAcento = \(t\?: string\) => \(t \?\? ''\)/.test(chat) && /filter\(\(\[, v\]\) => v && v\.outro\)/.test(dados))
}

// ---- 13/12 (dono: "fazer com que não volte mais... vale para todas as correções já feitas e novas") ----
const raiz = new URL('..', import.meta.url).pathname
const ler = (f) => { const p = raiz + f; return existsSync(p) ? readFileSync(p, 'utf8') : '' }
const trecho = (f, inicio, fim = '\n]') => { const t = ler(f), i = t.indexOf(inicio); if (i < 0) return ''; const j = t.indexOf(fim, i); return j < 0 ? '' : t.slice(i, j + fim.length) }
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
// carrega um arquivo das funções (CommonJS) com peças falsas no lugar do banco, sem tocar em nada de verdade
const carregarFuncao = (f, falsos) => {
  if (!ler(f)) return null
  const m = { exports: {} }
  const req = (n) => { if (n in falsos) return falsos[n]; throw new Error('não previsto: ' + n) }
  try { new Function('module', 'exports', 'require', ler(f))(m, m.exports, req); return m.exports } catch { return null }
}
const tentar = (fn) => { try { return fn() } catch { return false } }

// 4) Cores escolhidas (#202): a camada de cores segue ligada; as 19 cores passam na conta de leitura; nenhuma cor fixa nova
//    entra nos estilos sem acompanhar a cor escolhida.
{
  const camada = ler('src/cores-escolhidas.css')
  trava('Cores escolhidas: a camada de cores segue ligada no app todo', /import '\.\/cores-escolhidas\.css'/.test(ler('src/main.tsx'))
    && /^html:root\[data-tema-banco\] \{/m.test(camada) && (camada.match(/\[data-tema-banco\]/g) ?? []).length > 1400
    && /from '\.\.\/\.\.\/lib\/corLegivel'/.test(ler('src/telas/banco/Banco.tsx')) && /'--tb-sobre-acento': textoSobre\(/.test(ler('src/telas/banco/Banco.tsx')))
  const cor = await import(raiz + 'src/lib/corLegivel.ts').catch(() => null)
  const temas = tentar(() => new Function(stripTypeScriptTypes(trecho('src/lib/banco.ts', 'export const TEMAS').replace('export ', '')) + '\nreturn TEMAS')()) || []
  const reais = temas.filter((t) => t.fundo)
  const ruins = cor ? reais.filter((t) => {
    const { contraste: c, legivel: l, textoSobre: s, escurecer: e } = cor
    const escuro = t.claro ? t.texto : t.fundo, deg = [t.acento, e(t.acento, 0.2)], sobreDeg = s(deg, escuro)
    const texto = [c(t.texto, t.fundo), c(t.texto, t.cartao), c(l(t.acento, t.cartao, t.texto), t.cartao), c(l(t.ouro, t.cartao, t.texto), t.cartao),
      ...[t.claro ? '#c8372d' : '#ff6b6b', t.claro ? '#12814f' : '#4fe3a1', t.claro ? '#a8640c' : '#ffc857'].map((x) => c(l(x, t.cartao, t.texto), t.cartao))]
    const botoes = [c(s(t.acento, escuro), t.acento), c(s(t.ouro, escuro), t.ouro), ...deg.map((x) => c(sobreDeg, x))]
    return texto.some((n) => n < 4.5) || botoes.some((n) => n < 3)
  }) : reais
  trava(`Cores escolhidas: as ${reais.length} cores passam na conta de leitura (texto 4,5; botão 3)${ruins.length ? ' — ilegível em: ' + ruins.map((t) => t.titulo).join(', ') : ''}`, reais.length >= 19 && ruins.length === 0)
  const base = tentar(() => JSON.parse(ler('scripts/cores-fixas-base.json')))
  const agora = tentar(() => levantar(raiz.replace(/\/$/, '')))
  const temVersao = new Set()
  for (const m of camada.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) for (const p of m[1].split(',')) temVersao.add(cauda(p))
  const novas = []
  if (base && agora) {
    for (const [f, lista] of Object.entries(agora.css)) for (const k of lista) {
      if ((base.css[f] ?? []).includes(k)) continue
      if (!k.split(' | ')[0].split(',').every((p) => temVersao.has(cauda(p)))) novas.push(`${f}: ${k}`)
    }
    for (const [f, n] of Object.entries(agora.telas)) if (n > (base.telas[f] ?? 0)) novas.push(`${f}: ${n - (base.telas[f] ?? 0)} cor(es) fixa(s) nova(s) na tela`)
  }
  for (const x of novas.slice(0, 10)) console.log('      cor fixa nova sem a cor escolhida: ' + x)
  trava('Cores escolhidas: nenhuma cor fixa nova nos estilos sem acompanhar a cor escolhida', Boolean(base && agora) && novas.length === 0)
}

// 5) Número vazio não derruba a tela (#171): numBR devolve "-" e as telas de números usam numBR; bloco com erro fica só no bloco.
{
  const n = await import(raiz + 'src/lib/numero.ts').catch(() => null)
  const certo = n && n.numBR(undefined) === '-' && n.numBR(null) === '-' && n.numBR('') === '-' && n.numBR(NaN) === '-' && n.numBR(5000) === '5.000' && n.numBR('12') === '12'
  const telas = ['src/telas/Sala.tsx', 'src/telas/AlertasRecursos.tsx', 'src/telas/DadosTela.tsx', 'src/telas/RankingDiretorias.tsx', 'src/telas/DadosPublicos.tsx', 'src/telas/banco/botoes.tsx', 'src/telas/banco/cartoes.tsx']
  trava('Número vazio não derruba a tela (numBR e proteção por bloco)', Boolean(certo) && telas.every((f) => /numBR\(/.test(ler(f)))
    && /ProtecaoBloco/.test(ler('src/App.tsx')) && (ler('src/telas/MesaEditavel.tsx').match(/<ProtecaoBloco /g) ?? []).length >= 3)
}

// 6) Telas que quebravam: Vacinação/PNI sem mês (#161), bloco na barra de cima (#107), bloco maximizado (#96),
//    tela branca depois de publicar (#93), sentinela e proteção (#172).
{
  const dt = ler('src/telas/DadosTela.tsx'), me = ler('src/telas/MesaEditavel.tsx'), pr = ler('src/Protecao.tsx'), mn = ler('src/main.tsx')
  trava('Vacinação (PNI) abre mesmo sem mês no dado', /const pn = pnBruto && typeof pnBruto\.valor === 'number' \? pnBruto : null/.test(dt) && /MES_NOME\[\(Number\(pn\.ate_mes\) \|\| 0\) - 1\]/.test(dt) && !/MES_NOME\[pn\.ate_mes - 1\]\.toUpperCase/.test(dt))
  const iSlot = me.indexOf("setSlot(document.getElementById('lateral-slot'))"), iMax = me.indexOf('if (max) return (')
  trava('Mesa: bloco na barra de cima e bloco maximizado não quebram a tela', /\{!naDados && barra\(\)\}/.test(me) && !/\{barra\}/.test(me) && iSlot > 0 && iMax > iSlot)
  trava('Nunca tela branca: recarrega depois de publicar, sentinela e proteção ligadas', /addEventListener\('vite:preloadError'/.test(pr) && /location\.reload\(\)/.test(pr)
    && /ligarSentinela\(/.test(mn) && /<Protecao>/.test(mn) && /className="aviso-versao"|aviso-versao/.test(ler('src/estilo.css')))
}

// 7) Aviso de erro no WhatsApp do dono (#203): explica arquivo que não carregou e não chama qualquer tela de "tela /".
{
  const da = carregarFuncao('functions/dono-aviso.js', { 'firebase-admin': {}, './aparelhos': { tokensDe: async () => ({}) } })
  const ok = da && typeof da.explicar === 'function' && typeof da.ondeErro === 'function' && /imagem/.test(da.explicar('carga', 'não carregou: img https://x/brasao.png')) && /aparência/.test(da.explicar('carga', 'não carregou: link x'))
    && da.ondeErro('/') === 'uma tela do app' && da.ondeErro('') === 'uma tela do app' && da.ondeErro('#chat') === 'tela #chat'
  const usos = ['functions/erros-whatsapp-rodar.js', 'functions/vigias.js'].map(ler).join('\n')
  trava('Aviso de erro técnico em português, sem "tela /"', Boolean(ok) && !/tela \$\{(r|x)\.tela \|\| 'sem nome'\}/.test(usos))
}

// 8) Apagar pessoa libera o e-mail (#170), mas nunca apaga o dono nem quem ainda tem acesso.
{
  const banco = (dados, apagados) => ({
    'firebase-admin': {
      database: () => ({ ref: (p) => ({ once: async () => ({ val: () => (p ? p.split('/').reduce((o, k) => (o == null ? o : o[k]), dados) : dados) ?? null }), update: async () => {} }) }),
      auth: () => ({ getUser: async (uid) => ({ uid, email: uid === 'dono' ? 'bene.jr84@gmail.com' : uid + '@x.com' }), deleteUser: async (uid) => { apagados.push(uid) } }),
    },
  })
  const apagados = []
  const dados = { orgaos: { semed: { usuarios: { ana: { ativo: true } } } }, timeadm: { clientes: { semed: { id: 'semed' } } } }
  const c = carregarFuncao('functions/contas.js', banco(dados, apagados))
  const r = c && typeof c.apagarContaSemAcesso === 'function' ? await Promise.all(['dono', 'ana', 'saiu'].map((u) => c.apagarContaSemAcesso(u).catch(() => ({ erro: true })))) : []
  trava('Liberar e-mail: nunca apaga o dono nem quem ainda tem acesso; apaga só quem não tem mais nada', r.length === 3
    && r[0].apagada === false && r[1].apagada === false && r[2].apagada === true && apagados.join() === 'saiu')
}

// 9) Código de entrada do Time ADM pelo WhatsApp (#199 a #201): só para o dono, só com a senha certa, pelo celular das 2 etapas.
{
  const t = semComentario(ler('functions/codigoWhats.js'))
  trava('Código pelo WhatsApp só para o dono, com senha, 5 minutos e limite de tentativas', /if \(email !== DONO\) return res\.status\(403\)/.test(t)
    && /\(await senhaCerta\(DONO, senha\)\) !== dono\.uid/.test(t) && /crypto\.randomInt\(/.test(t) && /const VALIDADE = 5 \* 60e3/.test(t)
    && /const TENTATIVAS = 5\b/.test(t) && /const POR_HORA = 5\b/.test(t) && /enrolledFactors/.test(t) && !/b\.(fone|telefone|celular|numero)\b/.test(t)
    && /'Código de entrada do Time ADM'/.test(t) && /require\('\.\/codigoWhats'\)/.test(ler('functions/index.js')))
}

// 10) Banco: apagar vistoria só pelo servidor com a senha (#190); IA do secretário só com a pasta dele (#189).
{
  const insp = (f) => tentar(() => String(JSON.parse(ler(f)).rules.orgaos.$orgao.inspecoes.$id['.write']).startsWith('newData.exists() &&'))
  trava('Apagar vistoria só pelo servidor, com a senha de 6 dígitos', insp('firebase/database.rules.json') && insp('firebase/timeoperacao.rules.json')
    && /const pinOk = \(x\) => typeof x === 'string' && \/\^\\d\{6\}\$\/\.test\(x\)/.test(ler('functions/apagar.js')))
  const fed = carregarFuncao('functions/ia-federais.js', new Proxy({}, { has: () => true, get: () => ({}) }))
  const ia = ler('functions/ia.js')
  const v = { ministerios: { saude: { total: 5 }, educacao: { total: 9 } }, cidades: [1], total: 14 }
  const r = tentar(() => fed.recortar('transferencias_federais', v, 'saude'))
  trava('IA dos recursos federais: secretário recebe só a pasta dele', /enxuto\(recortarFederais\(f, v, area\)\)/.test(ia)
    && Boolean(r) && Object.keys(r.ministerios).join() === 'saude' && r.total === 5 && !('cidades' in r) && tentar(() => fed.recortar('transferencias_federais', v, null) === v))
}

// 11) Outros já corrigidos: IA sem consulta que pedia índice (#152), listas da reunião (#157), aviso de cadastro na conta certa (#151),
//     WhatsApp sem botões (#167), convite que falha desfaz a conta (25/11), 2 etapas confirmam a senha (26/11).
{
  const semIndice = ['functions/ia.js', 'functions/passe.js', 'src/telas/AnaliseIA.tsx'].every((f) => ler(f) && !/orderByChild\('em'\)/.test(semComentario(ler(f))))
  trava('IA dos Dados públicos e passe sem consulta que dava erro 500', semIndice)
  trava('Reunião com os técnicos: listas não quebram letra por letra', /const frases = \(v\) =>/.test(ler('functions/ia.js')) && /manter: frases\(r\.manter\)/.test(ler('functions/ia.js')))
  const avisos = ['functions/alertas.js', 'functions/semanal.js', 'functions/vigias.js'].map((f) => semComentario(ler(f))).join('\n')
  trava('Aviso de cadastro vai para o aparelho da conta certa', /tokensDe/.test(avisos) && !/ref\(`push_tokens\/\$\{uid\}`\)\.(get|once)/.test(avisos) && /async function ultimoDono/.test(ler('functions/aparelhos.js')))
  trava('WhatsApp só com botões quando WHATSAPP_BOTOES=1', /const COM_BOTOES = \(\) => process\.env\.WHATSAPP_BOTOES === '1'/.test(ler('functions/alertas.js')))
  trava('Convite que falha não deixa conta solta', /if \(contaNova\) await user\.delete\(\)/.test(ler('src/lib/acesso.ts')))
  trava('2 etapas: confirma a senha antes de ligar e desligar', /reauthenticateWithCredential\(u, EmailAuthProvider\.credential/.test(ler('src/lib/duasEtapas.ts'))
    && (ler('src/telas/BlocoDuasEtapas.tsx').match(/await confirmarSenhaAtual\(u, senha\)/g) ?? []).length >= 2)
}

// chamada de voz e vídeo (dono 13/12): travas próprias, iguais nos três apps
// Chamada (13/12): o celular só toca com o app fechado se a chamada existe, é para a pessoa e ainda está tocando;
// a notificação vale 45 s e não leva nada da conversa.
{
  const f = readFileSync(new URL('../functions/chamadas.js', import.meta.url), 'utf8')
  trava('chamada: aviso no celular confere a chamada antes de tocar', /c\.para !== uid \|\| c\.status !== 'chamando'/.test(f) && /TTL: String\(TEMPO\)/.test(f) && /const TEMPO = 45/.test(f))
  trava('chamada: servidor da Cloudflare só para quem está logado e para no teto do mês', /await admin\.auth\(\)\.verifyIdToken\(tk\)/.test(f) && /if \(\(Number\(tot\.val\(\)\) \|\| 0\) >= teto\) return res\.json\(\{ iceServers: \[\], motivo: 'teto' \}\)/.test(f) && /const GRATIS_GB = 1000/.test(f))
  trava('chamada: servidor e contador publicados', /gcloud functions deploy chamadaServidores/.test(readFileSync(new URL('../functions/publicar-acoes.sh', import.meta.url), 'utf8')) && readFileSync(new URL('../functions/publicar-acoes.sh', import.meta.url), 'utf8').includes("evento chamadaUso chamadaUso created '/chamadas_uso/{mes}/{k}'"))
  trava('chamada: aviso no celular está publicado junto com as funções', readFileSync(new URL('../functions/publicar-acoes.sh', import.meta.url), 'utf8').includes("evento chamadaPush chamadaPush created '/chamadas_para/{uid}/{id}'"))
}
await import('../src/chamada/trava.mjs')
if (falhas.length) { console.error(`\n${falhas.length} trava(s) falharam: um erro já corrigido voltou.`); process.exit(1) }
console.log('\nTodas as travas do Nosso Time passaram.')
