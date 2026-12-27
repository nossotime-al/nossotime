/*
 * Termo de uso e política de privacidade dos três apps (dono 27/12 17h52: "criar as regras e o termo de uso com tudo que o nosso time
 * faz e as permissões que ele pede, para que o usuário não reclame depois que não autorizou algo ... cada alteração no app se atualiza tudo").
 *
 * Este arquivo é o MESMO nos três apps (nossotime, timeoperacao, timeadm): o original fica no nossotime, em src/termo/, e os outros
 * guardam uma cópia que a trava (scripts/trava-termo.mjs) confere a cada publicação. Ele não usa React: desenha por cima do app,
 * com o próprio estilo, para valer igual em qualquer tela.
 *
 *  - exigirAceite: depois de entrar, se a pessoa não tem um aceite que ainda vale (termo.aceite_desde), mostra o termo e só deixa seguir com o aceite.
 *    O aceite fica em termo_aceites/{uid}/v{versão} com a hora do servidor, o app e o tipo de aparelho. No "Entrar como" não pede
 *    e não grava (o dono nunca aceita por ninguém; a regra do banco também barra).
 *  - instalarPermissoes: antes de o aparelho perguntar (microfone, câmera, localização, notificações, tela, ditado), explica para
 *    que serve, com o item do termo. Vale para qualquer botão, novo ou antigo, porque troca as funções do navegador uma vez só.
 *  - abrirTermo: o termo inteiro, sempre à mão pelo endereço #termo (menu do app e botão do Timi).
 */
import TERMO_EMBUTIDO from './termo.json' with { type: 'json' }

export type AppTermo = 'nossotime' | 'timeemcampo' | 'timeadm'
type Secao = { id: string; titulo: string; blocos: string[] }
type Permissao = { nome: string; para: string; quando: string; apps: AppTermo[] }
export type Termo = {
  /** aceite_desde: a última versão com mudança importante (dado guardado, permissão do aparelho ou quem vê). Só ela pede o aceite de novo. */
  versao: string; aceite_desde?: string; data: string; empresa: { nome: string; cnpj: string; contato: string }; apps: Record<AppTermo, string>
  regras: string[]; termo: Secao[]; privacidade: Secao[]; permissoes: Record<string, Permissao>
  perguntas: { se: string; resposta: string; abrir?: string; geral?: boolean; exemplos?: string[] }[]
}
export type TipoPermissao = 'microfone' | 'camera' | 'localizacao' | 'notificacoes' | 'tela' | 'ditado'
export type Aceite = { versao: string; em?: number; app: AppTermo; aparelho: string; leu_tudo: boolean }
type Banco = {
  /** lê um caminho do banco (null quando não existe) */
  ler: (caminho: string) => Promise<unknown>
  /** grava um caminho do banco; quem integra põe a hora do servidor no campo "em" */
  gravar: (caminho: string, dados: Record<string, unknown>) => Promise<void>
}

/** Desenho escolhido pelo dono para a tela do aceite: 'a' Cartão de regras, 'b' Leitor com índice, 'c' Passo a passo. */
export const DESENHO_ACEITE: 'a' | 'b' | 'c' = 'b'

let termo: Termo = TERMO_EMBUTIDO as Termo
export const termoAtual = () => termo
export const chaveVersao = (v = termo.versao) => 'v' + v.replace(/\./g, '_')
const maior = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) } return false }

/** O termo do ar fica em nossotime.site/termo.json: um app que ainda não foi publicado de novo pega a versão nova de lá. */
export async function buscarTermoDoAr(endereco = 'https://nossotime.site/termo.json') {
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 4000)
    const r = await fetch(endereco, { cache: 'no-store', signal: c.signal }); clearTimeout(t)
    if (!r.ok) return termo
    const novo = await r.json() as Termo
    if (novo?.versao && Array.isArray(novo.termo) && Array.isArray(novo.privacidade) && maior(novo.versao, termo.versao)) termo = novo
  } catch { /* sem internet ou sem o arquivo: fica a cópia do app */ }
  return termo
}

/* ------------------------------------------------------------------ texto */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const marca = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
export function preencher(s: string) {
  return s.replace('{empresa}', termo.empresa.nome).replace('{cnpj}', termo.empresa.cnpj).replace('{contato}', termo.empresa.contato)
}
const listaPermissoes = (app?: AppTermo) => Object.entries(termo.permissoes).filter(([, p]) => !app || p.apps.includes(app))
/** Os blocos viram parágrafos e listas. "{permissoes}" vira a lista do que o aparelho pede. */
function blocosHtml(blocos: string[], app?: AppTermo) {
  let h = '', lista = false
  const fecha = () => { if (lista) { h += '</ul>'; lista = false } }
  for (const b0 of blocos) {
    if (b0 === '{permissoes}') {
      fecha()
      h += '<div class="tu-perms">' + listaPermissoes(app).map(([k, p]) => `<div class="tu-perm"><span class="tu-perm-ic" aria-hidden="true">${ICONE[k] ?? ''}</span><div><b>${esc(p.nome)}</b><p>${esc(p.para)}</p><small>${esc(p.quando)}</small></div></div>`).join('') + '</div>'
      continue
    }
    const b = preencher(b0)
    if (b.startsWith('- ')) { if (!lista) { h += '<ul>'; lista = true } h += `<li>${marca(b.slice(2))}</li>`; continue }
    fecha()
    h += /^\*\*[^*]+\*\*$/.test(b) ? `<h4>${marca(b.slice(2, -2))}</h4>` : `<p>${marca(b)}</p>`
  }
  fecha()
  return h
}
/** O texto puro de uma seção, para o Timi e as travas. */
export const textoDaSecao = (s: Secao) => s.blocos.map((b) => preencher(b).replace(/\*\*/g, '').replace(/^- /, '• ')).join('\n')

/* ------------------------------------------------------------------ o Timi sabe o termo de cor */
/*
 * Dono 27/12 19h04: "Coloque o Timi pra decorar eles e memorizar". O Timi responde qualquer pergunta sobre as regras, o termo e a
 * privacidade pelo próprio texto em vigor: 1) as perguntas prontas (termo.json > perguntas); 2) "regra 3"; 3) a parte do termo que
 * mais combina com a pergunta, com as frases que falam do assunto e o nome da parte. Mudou o termo, muda a resposta.
 * A trava (scripts/trava-termo.mjs) confere que cada parte do termo é achada pelo próprio título.
 */
const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const VAZIAS = new Set('a o as os um uma uns umas de do da dos das no na nos nas em e ou que se me eu voce vc meu minha meus minhas seu sua seus suas por para pra pro com sem ao aos como qual quais quem onde quando porque por que isso isto esse essa este esta tem ter ser sao e foi vai pode posso app aplicativo sistema nosso time timi termo termos uso regra regras politica privacidade diz fala sobre o que lei lgpd parte dados'.split(' '))
const raiz = (w: string) => w.replace(/(?:mente|coes|cao|oes|ao|res|ns|s|es|a|o|e)$/, '').slice(0, 7)
const palavras = (t: string) => sem(t).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !VAZIAS.has(w)).map(raiz)
/** A pergunta fala do termo? (para não roubar pedido de trabalho) */
export const falaDoTermo = (t: string) => /\b(?:termos? de uso|(?:o|no|do|pelo|neste|nesse) termo(?: (?:diz|fala|permite|deixa|garante|promete|explica|conta))?(?:$| (?:diz|fala|de|sobre|permite|deixa))|regras? de uso|regras? do (?:app|nosso time|sistema)|(?:as|nas|das) regras(?: (?:dizem|falam|permitem|deixam))?(?:$| (?:dizem|falam|sobre|de|permitem|deixam))|politica de privacidade|privacidade|lgpd|protecao de dados|dados pessoais|meus dados|permiss(?:ao|oes) do (?:app|aparelho|celular)|consentimento|o que (?:eu )?aceitei)\b/.test(sem(t))
type Achado = { resposta: string; parte: string; abrir: string }
const frasesDa = (s: Secao, app: AppTermo) => s.blocos.flatMap((x) => (x === '{permissoes}' ? listaPermissoes(app).map(([, p]) => `${p.nome}: ${p.para} ${p.quando}`) : [preencher(x).replace(/\*\*/g, '').replace(/^- /, '')])).filter((x) => !/^[^.:]{1,40}$/.test(x) || x.includes(':'))
const pronta = (p: Termo['perguntas'][number], app: AppTermo): Achado => {
  if (p.resposta === 'regras') return { parte: 'Regras de uso', abrir: 'termo', resposta: `As regras de uso (versão ${termo.versao}):\n\n${termo.regras.map((x, i) => `${i + 1}. ${preencher(x)}`).join('\n')}\n\nO termo inteiro e a privacidade estão no menu, em Termo de uso e privacidade.` }
  if (p.resposta === 'permissoes') return { parte: 'O que o aparelho pede e para quê', abrir: 'termo', resposta: `O app só pede acesso ao aparelho quando você toca no botão que precisa dele, e explica antes:\n\n${listaPermissoes(app).map(([, x]) => `${x.nome}: ${x.para}`).join('\n')}\n\nSe você negar, só aquela função deixa de funcionar.` }
  const sec = /^secao:(.+)$/.exec(p.resposta)?.[1], s = sec ? [...termo.termo, ...termo.privacidade].find((x) => x.id === sec) : null
  if (s) return { parte: s.titulo, abrir: 'termo', resposta: `${frasesDa(s, app).join('\n')}\n\nIsso está no termo de uso, na parte "${s.titulo}".` }
  return { parte: '', abrir: p.abrir ?? 'termo', resposta: preencher(p.resposta) }
}
const casa = (p: Termo['perguntas'][number], b: string) => { try { return new RegExp(p.se).test(b) } catch { return false } }
export function buscarNoTermo(pergunta: string, app: AppTermo = 'nossotime'): Achado | null {
  const b = sem(pergunta).replace(/[?!.,;:"]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!b) return null
  // 1. as perguntas prontas (as gerais ficam para o fim)
  const certa = termo.perguntas.find((p) => !p.geral && casa(p, b)); if (certa) return pronta(certa, app)
  // 2. "qual é a regra 3?"
  const n = /\bregra (?:n(?:umero|o)? ?)?(\d{1,2})\b/.exec(b)
  if (n) { const i = Number(n[1]) - 1, r = termo.regras[i]; return r ? { parte: 'Regras de uso', abrir: 'termo', resposta: `Regra ${i + 1}: ${preencher(r)}` } : { parte: 'Regras de uso', abrir: 'termo', resposta: `As regras de uso vão de 1 a ${termo.regras.length}.` } }
  // 3. a parte do termo que mais combina; palavra rara pesa mais
  const geral = termo.perguntas.find((p) => p.geral && casa(p, b))
  if (!falaDoTermo(b) && !geral) return null
  const q = new Set(palavras(b))
  if (q.size || [...termo.termo, ...termo.privacidade].some((x) => b.includes(sem(x.titulo).replace(/[^a-z0-9 ]+/g, ' ').trim()))) {
    const todas = [...termo.termo, ...termo.privacidade].map((s) => ({ s, frases: frasesDa(s, app), titulo: new Set(palavras(s.titulo)) }))
    const df = new Map<string, number>()
    for (const t of todas) for (const f of t.frases) for (const w of new Set(palavras(f))) df.set(w, (df.get(w) ?? 0) + 1)
    let melhor: { s: Secao; nota: number; frases: string[] } | null = null
    for (const t of todas) {
      const nota = (f: string) => { const w = new Set(palavras(f)); let k = 0; for (const x of q) if (w.has(x)) k += 1 / (df.get(x) ?? 1); return k }
      const boas = t.frases.map((f) => [f, nota(f)] as const).filter(([, k]) => k > 0).sort((x, y) => y[1] - x[1])
      let total = boas.slice(0, 3).reduce((s, [, k]) => s + k, 0); for (const x of q) if (t.titulo.has(x)) total += 1.5
      // a pergunta traz o nome da parte ("o que diz o termo sobre quem vê o quê"): é ela
      if (b.includes(sem(t.s.titulo).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim())) total += 10
      if (total > 0.2 && (!melhor || total > melhor.nota)) melhor = { s: t.s, nota: total, frases: boas.slice(0, 3).map(([f]) => f) }
    }
    if (melhor) return { parte: melhor.s.titulo, abrir: 'termo', resposta: `${melhor.frases.join('\n')}\n\nIsso está no termo de uso, na parte "${melhor.s.titulo}" (menu, Termo de uso e privacidade).` }
  }
  return geral ? pronta(geral, app) : null
}

/* ------------------------------------------------------------------ estilo */
const ICONE: Record<string, string> = {
  regras: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  termo: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
  privacidade: '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 018 0v3"/><circle cx="12" cy="15.5" r="1.3"/></svg>',
  microfone: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>',
  localizacao: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0113 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/></svg>',
  notificacoes: '<svg viewBox="0 0 24 24"><path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 004 0"/></svg>',
  tela: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M9.5 10.5L12 8l2.5 2.5M12 8v5"/></svg>',
  ditado: '<svg viewBox="0 0 24 24"><path d="M4 12h2M8 8v8M12 5v14M16 8v8M20 12h-2"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fechar: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  seta: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  voltar: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
}
const CSS = `
.tu-raiz{--tu-fundo:#F3F5F9;--tu-folha:#fff;--tu-sup:#F6F8FB;--tu-tinta:#0A2540;--tu-suave:#55657C;--tu-linha:#E1E7F0;--tu-acento:#1B3A8C;--tu-ouro:#D9A637;--tu-verde:#0E7C55;--tu-sombra:0 1px 0 rgba(10,37,64,.04),0 24px 60px -18px rgba(10,37,64,.28);
 position:fixed;inset:0;height:100vh;height:100dvh;overflow:hidden;z-index:2147483000;display:flex;color:var(--tu-tinta);font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;background:radial-gradient(70vmax 60vmax at -10% -20%,rgba(27,58,140,.16),transparent 60%),radial-gradient(50vmax 50vmax at 110% 110%,rgba(217,166,55,.14),transparent 60%),var(--tu-fundo);animation:tu-entra .32s cubic-bezier(.2,.8,.2,1)}
.tu-raiz.tu-escuro{--tu-fundo:#061630;--tu-folha:#0B1F3F;--tu-sup:#102A52;--tu-tinta:#F5F8FF;--tu-suave:#9DB3D9;--tu-linha:rgba(143,184,255,.16);--tu-acento:#8FB8FF;--tu-ouro:#ECC35E;--tu-verde:#34D399;--tu-sombra:0 30px 80px -20px rgba(0,0,0,.6)}
.tu-raiz *{box-sizing:border-box;min-width:0}
.tu-corpo,.tu-ler,.tu-palco,.tu-etapa,.tu-texto-cx,.tu-trilho{min-height:0}
.tu-ler,.tu-etapa,.tu-texto-cx,.tu-trilho,.tu-a{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}
.tu-barra,.tu-rodape,.tu-chips,.tu-mini{flex:none}.tu-raiz h1,.tu-raiz h2,.tu-raiz h3,.tu-raiz h4{font-family:Outfit,Inter,system-ui,sans-serif;letter-spacing:-.02em;margin:0;font-weight:650;line-height:1.2}
.tu-raiz p{margin:0 0 .7em}.tu-raiz ul{margin:0 0 .8em;padding-left:1.15em}.tu-raiz li{margin:.28em 0}.tu-raiz li::marker{color:var(--tu-ouro)}.tu-raiz b{font-weight:650}
.tu-raiz svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.tu-raiz button{font:inherit;cursor:pointer;border-radius:14px;min-height:48px;border:1px solid transparent;transition:background-color .18s,border-color .18s,transform .14s,box-shadow .18s,opacity .18s;-webkit-tap-highlight-color:transparent}
.tu-raiz button:active:not(:disabled){transform:scale(.97)}.tu-raiz :focus-visible{outline:2.5px solid var(--tu-acento);outline-offset:2px}
.tu-prim{background:linear-gradient(180deg,#F0C75A,#D9A637);color:#0A2540;font-weight:750;padding:0 26px;display:inline-flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 10px 24px -10px rgba(217,166,55,.9),inset 0 1px 0 rgba(255,255,255,.45)}
.tu-prim:hover:not(:disabled){box-shadow:0 14px 30px -10px rgba(217,166,55,1),inset 0 1px 0 rgba(255,255,255,.5)}.tu-prim:disabled{opacity:.42;cursor:not-allowed;box-shadow:none}
.tu-sec{background:transparent;border-color:var(--tu-linha)!important;color:var(--tu-tinta);font-weight:650;padding:0 20px;display:inline-flex;align-items:center;justify-content:center;gap:8px}.tu-sec:hover{background:color-mix(in srgb,var(--tu-acento) 8%,transparent)}
.tu-txt{background:none;border:0!important;color:var(--tu-acento);font-weight:650;padding:0 6px;min-height:40px!important}
.tu-marca{display:flex;align-items:center;gap:10px;font-family:Outfit,Inter,sans-serif;font-weight:750;font-size:17px;letter-spacing:-.02em}.tu-marca i{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:#0A2540;color:#F3D27A;font-style:normal;font-size:16px;box-shadow:inset 0 0 0 1px rgba(243,210,122,.35)}
.tu-ver{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:700;background:var(--tu-sup);border:1px solid var(--tu-linha);color:var(--tu-suave)}
.tu-texto h3{font-size:21px;margin:0 0 12px;scroll-margin-top:24px}.tu-texto h4{font-size:15px;margin:18px 0 6px;color:var(--tu-acento)}.tu-texto section{padding:26px 0;border-bottom:1px solid var(--tu-linha)}.tu-texto section:last-child{border-bottom:0}
.tu-perms{display:grid;gap:10px;margin:6px 0 14px}.tu-perm{display:flex;gap:14px;padding:14px 16px;border-radius:16px;background:var(--tu-sup);border:1px solid var(--tu-linha)}.tu-perm p{margin:2px 0 4px}.tu-perm small{color:var(--tu-suave);font-size:13px}
.tu-perm-ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:20px;color:var(--tu-acento);background:color-mix(in srgb,var(--tu-acento) 12%,transparent);flex:none}
.tu-marcar{display:flex;align-items:flex-start;gap:12px;cursor:pointer;user-select:none;font-weight:550;line-height:1.45}.tu-marcar input{position:absolute;opacity:0;pointer-events:none}
.tu-caixa{width:24px;height:24px;border-radius:8px;border:2px solid var(--tu-suave);display:grid;place-items:center;flex:none;transition:all .18s;color:transparent;font-size:15px;margin-top:1px}
.tu-marcar input:checked+.tu-caixa{background:var(--tu-verde);border-color:var(--tu-verde);color:#fff;transform:scale(1.06)}.tu-marcar input:focus-visible+.tu-caixa{outline:2.5px solid var(--tu-acento);outline-offset:2px}.tu-marcar.tu-off{opacity:.45;cursor:not-allowed}
.tu-regras{list-style:none;padding:0!important;margin:0;display:grid;gap:4px;counter-reset:r}.tu-regras li{counter-increment:r;display:grid;grid-template-columns:34px 1fr;gap:12px;padding:12px 4px;margin:0;border-bottom:1px solid var(--tu-linha)}.tu-regras li:last-child{border-bottom:0}
.tu-regras li::before{content:counter(r);width:30px;height:30px;border-radius:10px;display:grid;place-items:center;font:700 13px Outfit,Inter,sans-serif;color:var(--tu-acento);background:color-mix(in srgb,var(--tu-acento) 11%,transparent)}
.tu-x{position:absolute;top:16px;right:16px;width:44px;min-height:44px!important;height:44px;border-radius:14px!important;background:var(--tu-folha);border-color:var(--tu-linha)!important;color:var(--tu-tinta);display:grid;place-items:center;font-size:19px;z-index:3}
.tu-progresso{height:4px;border-radius:4px;background:var(--tu-linha);overflow:hidden}.tu-progresso i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--tu-acento),var(--tu-ouro));transition:width .2s}
@keyframes tu-entra{from{opacity:0}to{opacity:1}}@keyframes tu-sobe{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.tu-raiz,.tu-raiz *{animation:none!important;transition:none!important}}

/* A · Cartão de regras */
.tu-a{align-items:center;justify-content:center;padding:28px;overflow:auto}.tu-a .tu-folha{width:min(680px,100%);background:var(--tu-folha);border:1px solid var(--tu-linha);border-radius:28px;box-shadow:var(--tu-sombra);padding:34px 38px 28px;animation:tu-sobe .42s cubic-bezier(.2,.8,.2,1)}
.tu-a h2{font-size:28px;margin:22px 0 6px}.tu-a .tu-sub{color:var(--tu-suave);margin-bottom:18px}.tu-a .tu-pe{display:grid;gap:18px;margin-top:22px;padding-top:22px;border-top:1px solid var(--tu-linha)}.tu-a .tu-botoes{display:flex;gap:12px;justify-content:flex-end;flex-wrap:wrap}
.tu-a .tu-folha.tu-completo{width:min(880px,100%)}.tu-a .tu-texto-cx{max-height:min(56vh,620px);overflow:auto;padding:0 8px 0 2px;margin:8px -8px 0 0}
@media(max-width:720px){.tu-a{padding:0;align-items:stretch}.tu-a .tu-folha{border-radius:0;border:0;padding:22px 18px calc(18px + env(safe-area-inset-bottom));min-height:100%;display:flex;flex-direction:column}.tu-a .tu-pe{margin-top:auto}.tu-a .tu-botoes>*{flex:1}.tu-a h2{font-size:24px}}

/* B · Leitor com índice */
.tu-b{flex-direction:row}.tu-b .tu-trilho{flex:0 0 300px;display:flex;flex-direction:column;gap:4px;padding:26px 18px;border-right:1px solid var(--tu-linha);background:color-mix(in srgb,var(--tu-folha) 72%,transparent);backdrop-filter:blur(18px);overflow:auto}
.tu-b .tu-trilho .tu-cap{font-size:11px;font-weight:800;letter-spacing:.06em;color:var(--tu-suave);padding:18px 12px 6px;text-transform:uppercase}
.tu-b .tu-it{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:transparent;color:var(--tu-suave);font-weight:600;padding:0 12px;min-height:40px!important;border-radius:12px!important;font-size:14px}
.tu-b .tu-it .tu-pt{width:18px;height:18px;border-radius:50%;border:2px solid var(--tu-linha);display:grid;place-items:center;font-size:11px;color:transparent;flex:none;transition:all .2s}.tu-b .tu-it.tu-lido .tu-pt{background:var(--tu-verde);border-color:var(--tu-verde);color:#fff}
.tu-b .tu-it.tu-on{background:color-mix(in srgb,var(--tu-acento) 12%,transparent);color:var(--tu-tinta)}.tu-b .tu-it:hover{color:var(--tu-tinta)}
.tu-b .tu-corpo{flex:1;display:flex;flex-direction:column;position:relative}.tu-b .tu-ler{flex:1;overflow:auto;scroll-behavior:smooth;padding:44px clamp(20px,6vw,88px) 40px}.tu-b .tu-ler .tu-texto{max-width:760px;margin:0 auto}
.tu-b .tu-topo h2{font-size:clamp(28px,3.2vw,40px);margin:14px 0 8px}.tu-b .tu-topo p{color:var(--tu-suave);max-width:600px}
.tu-b .tu-regras-cx{margin:26px 0 8px;padding:8px 22px;border-radius:22px;background:var(--tu-folha);border:1px solid var(--tu-linha);box-shadow:var(--tu-sombra)}
.tu-b .tu-barra{display:flex;align-items:center;gap:22px;padding:16px clamp(20px,4vw,40px) calc(16px + env(safe-area-inset-bottom));border-top:1px solid var(--tu-linha);background:color-mix(in srgb,var(--tu-folha) 88%,transparent);backdrop-filter:blur(20px)}
.tu-b .tu-barra .tu-lido-txt{font-size:12.5px;color:var(--tu-suave);font-weight:600;margin-bottom:6px}.tu-b .tu-barra .tu-meio{flex:1;display:grid;gap:10px}.tu-b .tu-barra .tu-botoes{display:flex;gap:10px}
.tu-b .tu-chips{display:none}
@media(max-width:900px){.tu-b{flex-direction:column}.tu-b .tu-trilho{display:none}.tu-b .tu-chips{display:flex;gap:8px;overflow-x:auto;padding:12px 16px;border-bottom:1px solid var(--tu-linha);background:var(--tu-folha);scrollbar-width:none}.tu-b .tu-chips button{white-space:nowrap;min-height:38px!important;border-radius:999px!important;padding:0 14px;background:var(--tu-sup);border-color:var(--tu-linha)!important;color:var(--tu-tinta);font-size:13px;font-weight:650}.tu-b .tu-chips button.tu-on{background:#0A2540;color:#fff}
 .tu-b .tu-ler{padding:22px 18px 24px}.tu-b .tu-barra{flex-direction:column;align-items:stretch;gap:12px;padding:14px 16px calc(14px + env(safe-area-inset-bottom))}.tu-b .tu-barra .tu-botoes>*{flex:1}.tu-b .tu-x{top:10px;right:10px}}

/* C · Passo a passo */
.tu-c{align-items:stretch}.tu-c .tu-lado{flex:0 0 340px;padding:40px 30px;display:flex;flex-direction:column;gap:28px;background:#0A2540;color:#fff}.tu-c .tu-lado .tu-marca{color:#fff}
.tu-c .tu-passos{list-style:none;margin:0;padding:0;display:grid;gap:6px}.tu-c .tu-passos li{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:16px;color:rgba(255,255,255,.6);font-weight:650;transition:all .2s}
.tu-c .tu-passos li i{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font:700 14px Outfit,Inter,sans-serif;font-style:normal;border:1.5px solid rgba(255,255,255,.3);flex:none}
.tu-c .tu-passos li.tu-on{background:rgba(255,255,255,.08);color:#fff}.tu-c .tu-passos li.tu-on i{background:#F3D27A;border-color:#F3D27A;color:#0A2540}.tu-c .tu-passos li.tu-feito i{background:rgba(52,211,153,.18);border-color:#34D399;color:#34D399}
.tu-c .tu-lado .tu-nota{margin-top:auto;font-size:13px;color:rgba(255,255,255,.6)}
.tu-c .tu-palco{flex:1;display:flex;flex-direction:column;overflow:hidden}.tu-c .tu-etapa{flex:1;overflow:auto;padding:52px clamp(22px,6vw,96px) 28px;animation:tu-sobe .36s cubic-bezier(.2,.8,.2,1)}.tu-c .tu-etapa>div{max-width:780px}
.tu-c .tu-etapa h2{font-size:clamp(26px,3vw,38px);margin:6px 0 10px}.tu-c .tu-etapa .tu-sub{color:var(--tu-suave);margin-bottom:22px;max-width:620px}.tu-c .tu-num{font:700 13px Outfit,Inter,sans-serif;color:var(--tu-ouro);letter-spacing:.06em;text-transform:uppercase}
.tu-c .tu-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}.tu-c .tu-cartao{padding:18px 18px 16px;border-radius:20px;background:var(--tu-folha);border:1px solid var(--tu-linha);box-shadow:var(--tu-sombra)}
.tu-c .tu-cartao h4{font-size:15px;margin:0 0 6px}.tu-c .tu-cartao p{color:var(--tu-suave);font-size:14px;margin:0}
.tu-c .tu-rodape{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px clamp(22px,6vw,96px) calc(16px + env(safe-area-inset-bottom));border-top:1px solid var(--tu-linha);background:var(--tu-folha)}.tu-c .tu-rodape .tu-botoes{display:flex;gap:10px}
.tu-c .tu-mini{display:none}
@media(max-width:900px){.tu-c{flex-direction:column}.tu-c .tu-lado{display:none}.tu-c .tu-mini{display:flex;align-items:center;gap:10px;padding:14px 16px;background:#0A2540;color:#fff;font-weight:650;font-size:14px}.tu-c .tu-mini .tu-progresso{flex:1;background:rgba(255,255,255,.15)}
 .tu-c .tu-etapa{padding:22px 18px}.tu-c .tu-rodape{padding:12px 16px calc(12px + env(safe-area-inset-bottom));flex-wrap:wrap}.tu-c .tu-rodape .tu-botoes{flex:1}.tu-c .tu-rodape .tu-botoes>*{flex:1}}

/* aviso antes da permissão */
.tu-p{align-items:flex-end;justify-content:center;background:rgba(3,10,24,.5);backdrop-filter:blur(6px)}.tu-p .tu-folha{width:min(460px,100%);margin:20px;background:var(--tu-folha);border:1px solid var(--tu-linha);border-radius:26px;box-shadow:var(--tu-sombra);padding:26px 24px 20px;animation:tu-sobe .34s cubic-bezier(.2,.8,.2,1)}
@media(min-width:721px){.tu-p{align-items:center}}@media(max-width:720px){.tu-p .tu-folha{margin:0;border-radius:26px 26px 0 0;padding-bottom:calc(20px + env(safe-area-inset-bottom))}}
.tu-p .tu-ic{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;font-size:28px;color:var(--tu-acento);background:color-mix(in srgb,var(--tu-acento) 12%,transparent);margin-bottom:16px}.tu-p .tu-ic.tu-dois{width:auto;padding:0 14px;gap:10px;display:inline-flex;align-items:center}
.tu-p h3{font-size:21px;margin-bottom:8px}.tu-p .tu-para{margin:0 0 6px}.tu-p .tu-sub{color:var(--tu-suave);font-size:13.5px}.tu-p .tu-botoes{display:flex;gap:10px;margin-top:20px}.tu-p .tu-botoes>*{flex:1}.tu-p .tu-ref{margin-top:10px;text-align:center}
.tu-confirma{position:absolute;inset:0;display:grid;place-items:center;background:rgba(3,10,24,.5);backdrop-filter:blur(4px);z-index:5;padding:20px}.tu-confirma .tu-folha{max-width:440px;background:var(--tu-folha);border-radius:24px;padding:24px;border:1px solid var(--tu-linha);box-shadow:var(--tu-sombra);animation:tu-sobe .3s}
.tu-confirma .tu-botoes{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}.tu-confirma .tu-botoes>*{flex:1}
.tu-aceito{display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:16px;background:color-mix(in srgb,var(--tu-verde) 12%,transparent);color:var(--tu-verde);font-weight:650;font-size:14px;margin:18px 0 0}
`
function estilo() {
  if (document.getElementById('tu-estilo')) return
  const s = document.createElement('style'); s.id = 'tu-estilo'; s.textContent = CSS; document.head.appendChild(s)
}
/** Escuro quando a tela do app é escura (Cockpit), claro nas outras. */
function escuro() {
  try {
    const cor = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g)?.map(Number)
    if (cor && cor.length >= 3 && (cor[3] === undefined || cor[3] > 0)) return 0.2126 * cor[0] + 0.7152 * cor[1] + 0.0722 * cor[2] < 90
    return matchMedia('(prefers-color-scheme: dark)').matches
  } catch { return false }
}
function camada(classe: string, rotulo: string) {
  estilo()
  const r = document.createElement('div')
  r.className = `tu-raiz ${classe}${escuro() ? ' tu-escuro' : ''}`
  r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', rotulo)
  // a proteção de tela dos apps não pode esconder nem barrar o termo
  r.dataset.semProtecao = '1'
  document.body.appendChild(r)
  const antes = document.activeElement as HTMLElement | null
  const prende = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return
    const f = [...r.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[href],[tabindex="0"]')].filter((x) => x.offsetParent !== null)
    if (!f.length) return
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  }
  r.addEventListener('keydown', prende)
  const trava = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'
  return { r, fechar: () => { r.remove(); document.documentElement.style.overflow = trava; antes?.focus?.() } }
}
const MARCA = (app: AppTermo) => `<div class="tu-marca"><i>${app === 'timeemcampo' ? 'T' : app === 'timeadm' ? 'A' : 'n'}</i>${esc(termo.apps[app] ?? 'Nosso Time')}</div>`
const quando = (ms?: number) => { if (!ms) return ''; const d = new Date(ms); return `${d.toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })}` }
const dataLonga = () => new Date(termo.data + 'T12:00:00-03:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Maceio' })
export const aparelho = () => { try { const t = matchMedia('(pointer: coarse)').matches, w = Math.min(screen.width, screen.height); return !t ? 'computador' : w >= 600 ? 'tablet' : 'celular' } catch { return 'computador' } }

/* ------------------------------------------------------------------ texto completo */
type Parte = { id: string; titulo: string; grupo: 'Regras' | 'Termo de uso' | 'Privacidade'; html: string }
function partes(app: AppTermo): Parte[] {
  return [
    { id: 'regras', titulo: 'Regras de uso', grupo: 'Regras', html: `<ol class="tu-regras">${termo.regras.map((x) => `<li><span>${marca(preencher(x))}</span></li>`).join('')}</ol>` },
    ...termo.termo.map((s) => ({ id: s.id, titulo: s.titulo, grupo: 'Termo de uso' as const, html: blocosHtml(s.blocos, app) })),
    ...termo.privacidade.map((s) => ({ id: s.id, titulo: s.titulo, grupo: 'Privacidade' as const, html: blocosHtml(s.blocos, app) })),
  ]
}
const textoInteiro = (app: AppTermo) => `<div class="tu-texto">${partes(app).map((p) => `<section id="tu-${p.id}" data-parte="${p.id}"><h3>${esc(p.titulo)}</h3>${p.html}</section>`).join('')}</div>`

/* B: leitor com índice. Serve ao aceite (desenho B) e a #termo. */
function leitor(r: HTMLElement, app: AppTermo, o: { aceite?: Aceite | null; aoAceitar?: (leuTudo: boolean) => void; aoRecusar?: () => void; aoFechar?: () => void }) {
  const ps = partes(app), grupos = ['Regras', 'Termo de uso', 'Privacidade'] as const
  r.innerHTML = `
    <nav class="tu-trilho" aria-label="Partes do termo">${MARCA(app)}${grupos.map((g) => `<div class="tu-cap">${g}</div>${ps.filter((p) => p.grupo === g).map((p) => `<button type="button" class="tu-it" data-ir="${p.id}"><span class="tu-pt">${ICONE.ok}</span>${esc(p.titulo)}</button>`).join('')}`).join('')}</nav>
    <div class="tu-corpo">
      <div class="tu-chips" role="tablist">${grupos.map((g, i) => `<button type="button" data-ir="${ps.find((p) => p.grupo === g)!.id}"${i ? '' : ' class="tu-on"'}>${g}</button>`).join('')}</div>
      ${o.aoFechar ? `<button type="button" class="tu-x" aria-label="Fechar o termo">${ICONE.fechar}</button>` : ''}
      <div class="tu-ler" tabindex="0">
        <div class="tu-texto"><div class="tu-topo"><span class="tu-ver">Versão ${esc(termo.versao)} · ${esc(dataLonga())}</span><h2>Regras, termo de uso e privacidade</h2><p>Tudo o que o ${esc(termo.apps[app])} faz, o que ele guarda, quem vê e o que o aparelho pede, em linguagem simples.</p>
        ${o.aceite ? `<div class="tu-aceito">${ICONE.ok}Você aceitou a versão ${esc(o.aceite.versao)} em ${esc(quando(o.aceite.em))}.</div>` : ''}</div></div>
        ${textoInteiro(app).replace('<section id="tu-regras" data-parte="regras">', '<section id="tu-regras" data-parte="regras" class="tu-regras-cx">')}
      </div>
      ${o.aoAceitar ? `<div class="tu-barra"><div class="tu-meio"><div><div class="tu-lido-txt" aria-live="polite">Role até o fim para liberar o aceite</div><div class="tu-progresso"><i></i></div></div>
        <label class="tu-marcar tu-off"><input type="checkbox" disabled><span class="tu-caixa">${ICONE.ok}</span><span>Li e aceito as regras, o termo de uso e a política de privacidade, versão ${esc(termo.versao)}.</span></label></div>
        <div class="tu-botoes"><button type="button" class="tu-sec" data-recusa>Não aceito</button><button type="button" class="tu-prim" data-aceita disabled>Aceitar e entrar${ICONE.seta}</button></div></div>` : ''}
    </div>`
  const ler = r.querySelector<HTMLElement>('.tu-ler')!, secoes = [...r.querySelectorAll<HTMLElement>('section[data-parte]')]
  const its = [...r.querySelectorAll<HTMLElement>('.tu-it')], chips = [...r.querySelectorAll<HTMLElement>('.tu-chips button')]
  const lidas = new Set<string>()
  let leuTudo = false
  const caixa = r.querySelector<HTMLInputElement>('.tu-marcar input'), aceitar = r.querySelector<HTMLButtonElement>('[data-aceita]'), txt = r.querySelector<HTMLElement>('.tu-lido-txt'), barra = r.querySelector<HTMLElement>('.tu-progresso i')
  const olhar = () => {
    const topo = ler.getBoundingClientRect().top, alto = ler.clientHeight
    let atual = secoes[0]?.dataset.parte ?? ''
    for (const s of secoes) { const b = s.getBoundingClientRect(); if (b.top - topo < alto * 0.35) atual = s.dataset.parte!; if (b.bottom - topo < alto) lidas.add(s.dataset.parte!) }
    const p = Math.min(1, (ler.scrollTop + alto) / Math.max(1, ler.scrollHeight))
    if (p > 0.985) { leuTudo = true; secoes.forEach((s) => lidas.add(s.dataset.parte!)) }
    its.forEach((b) => { b.classList.toggle('tu-on', b.dataset.ir === atual); b.classList.toggle('tu-lido', lidas.has(b.dataset.ir!)) })
    const g = ps.find((x) => x.id === atual)?.grupo
    chips.forEach((c) => c.classList.toggle('tu-on', ps.find((x) => x.id === c.dataset.ir)?.grupo === g))
    if (barra) barra.style.width = `${Math.round((leuTudo ? 1 : p) * 100)}%`
    if (caixa && txt && leuTudo && caixa.disabled) { caixa.disabled = false; caixa.closest('.tu-marcar')!.classList.remove('tu-off'); txt.textContent = 'Você chegou ao fim. Marque para aceitar.' }
    else if (txt && !leuTudo) txt.textContent = `Você leu ${Math.round(p * 100)}%. Role até o fim para liberar o aceite.`
  }
  ler.addEventListener('scroll', olhar, { passive: true })
  r.querySelectorAll<HTMLElement>('[data-ir]').forEach((b) => b.addEventListener('click', () => { r.querySelector(`#tu-${b.dataset.ir}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }))
  caixa?.addEventListener('change', () => { if (aceitar) aceitar.disabled = !caixa.checked })
  aceitar?.addEventListener('click', () => o.aoAceitar?.(leuTudo))
  r.querySelector('[data-recusa]')?.addEventListener('click', () => o.aoRecusar?.())
  r.querySelector('.tu-x')?.addEventListener('click', () => o.aoFechar?.())
  requestAnimationFrame(olhar)
  setTimeout(() => (r.querySelector('.tu-x') as HTMLElement | null ?? ler).focus(), 60)
}

/* A: cartão com as regras, o texto inteiro abre dentro do cartão. */
function cartao(r: HTMLElement, app: AppTermo, o: { aoAceitar: (leuTudo: boolean) => void; aoRecusar: () => void }) {
  let completo = false
  const desenha = () => {
    r.innerHTML = `<div class="tu-folha${completo ? ' tu-completo' : ''}">${MARCA(app)}
      <h2>${completo ? 'Termo de uso e privacidade' : 'Antes de começar'}</h2><p class="tu-sub">${completo ? `Versão ${esc(termo.versao)} · ${esc(dataLonga())}` : `Estas são as regras do ${esc(termo.apps[app])}. Leia e aceite para entrar. Versão ${esc(termo.versao)}.`}</p>
      ${completo ? `<div class="tu-texto-cx" tabindex="0">${textoInteiro(app)}</div>` : `<ol class="tu-regras">${termo.regras.map((x) => `<li><span>${marca(preencher(x))}</span></li>`).join('')}</ol>`}
      <div class="tu-pe"><button type="button" class="tu-txt" data-troca style="justify-self:start">${completo ? `${ICONE.voltar} Voltar às regras` : `Ler o termo completo e a privacidade ${ICONE.seta}`}</button>
        <label class="tu-marcar"><input type="checkbox"><span class="tu-caixa">${ICONE.ok}</span><span>Li e aceito as regras, o termo de uso e a política de privacidade, versão ${esc(termo.versao)}.</span></label>
        <div class="tu-botoes"><button type="button" class="tu-sec" data-recusa>Não aceito</button><button type="button" class="tu-prim" data-aceita disabled>Aceitar e entrar${ICONE.seta}</button></div></div></div>`
    const caixa = r.querySelector<HTMLInputElement>('input')!, aceitar = r.querySelector<HTMLButtonElement>('[data-aceita]')!
    caixa.addEventListener('change', () => { aceitar.disabled = !caixa.checked })
    aceitar.addEventListener('click', () => o.aoAceitar(completo))
    r.querySelector('[data-recusa]')!.addEventListener('click', o.aoRecusar)
    r.querySelector('[data-troca]')!.addEventListener('click', () => { completo = !completo; desenha() })
    setTimeout(() => r.querySelector<HTMLElement>('[data-troca]')?.focus(), 60)
  }
  desenha()
}

/* C: passo a passo: regras, o que guardamos, o que o aparelho pede, aceite. */
function passos(r: HTMLElement, app: AppTermo, o: { aoAceitar: (leuTudo: boolean) => void; aoRecusar: () => void }) {
  const nomes = ['Regras de uso', 'O que o app faz e guarda', 'O que o aparelho pede', 'Seu aceite']
  let i = 0
  const quemVe = termo.privacidade.find((s) => s.id === 'quemve'), dados = termo.privacidade.find((s) => s.id === 'dados')
  const etapa = () => {
    if (i === 0) return `<span class="tu-num">Passo 1 de 4</span><h2>Regras de uso</h2><p class="tu-sub">O que vale para todo mundo que usa o ${esc(termo.apps[app])}.</p><ol class="tu-regras">${termo.regras.map((x) => `<li><span>${marca(preencher(x))}</span></li>`).join('')}</ol>`
    if (i === 1) return `<span class="tu-num">Passo 2 de 4</span><h2>O que o app faz e o que ele guarda</h2><p class="tu-sub">Os dados do trabalho pertencem ao órgão. O Nosso Time não vende dados nem usa para publicidade.</p>
      <div class="tu-grade">${(dados?.blocos ?? []).filter((b) => b.startsWith('- **')).map((b) => { const m = /^- \*\*(.+?)\*\*:?\s*(.*)$/.exec(preencher(b)); return m ? `<div class="tu-cartao"><h4>${esc(m[1])}</h4><p>${marca(m[2])}</p></div>` : '' }).join('')}</div>
      <h4 style="margin:26px 0 10px">Quem vê o quê</h4><div class="tu-texto">${blocosHtml(quemVe?.blocos ?? [], app)}</div>`
    if (i === 2) return `<span class="tu-num">Passo 3 de 4</span><h2>O que o aparelho pede</h2><p class="tu-sub">Só quando você toca no botão que precisa. Antes do pedido do aparelho, o app explica de novo. Se você negar, só aquela função para.</p>${blocosHtml(['{permissoes}'], app)}`
    return `<span class="tu-num">Passo 4 de 4</span><h2>Seu aceite</h2><p class="tu-sub">O texto inteiro fica sempre no menu, em Termo de uso e privacidade. Se ele mudar, o app pede o seu aceite de novo.</p>
      <details class="tu-cartao" style="margin-bottom:20px"><summary style="cursor:pointer;font-weight:650">Ler o termo completo e a política de privacidade</summary><div style="margin-top:12px">${textoInteiro(app)}</div></details>
      <label class="tu-marcar"><input type="checkbox"><span class="tu-caixa">${ICONE.ok}</span><span>Li e aceito as regras, o termo de uso e a política de privacidade, versão ${esc(termo.versao)}.</span></label>`
  }
  const desenha = () => {
    r.innerHTML = `<aside class="tu-lado">${MARCA(app)}<ol class="tu-passos">${nomes.map((n, k) => `<li class="${k === i ? 'tu-on' : k < i ? 'tu-feito' : ''}"><i>${k < i ? ICONE.ok : k + 1}</i>${n}</li>`).join('')}</ol><p class="tu-nota">Versão ${esc(termo.versao)} · ${esc(dataLonga())}</p></aside>
      <div class="tu-palco"><div class="tu-mini">${k1(i)}<div class="tu-progresso"><i style="width:${((i + 1) / 4) * 100}%"></i></div></div><div class="tu-etapa" tabindex="0"><div>${etapa()}</div></div>
      <div class="tu-rodape"><button type="button" class="tu-txt" data-volta ${i ? '' : 'style="visibility:hidden"'}>${ICONE.voltar} Voltar</button><div class="tu-botoes">${i < 3 ? `<button type="button" class="tu-prim" data-vai>Continuar${ICONE.seta}</button>` : `<button type="button" class="tu-sec" data-recusa>Não aceito</button><button type="button" class="tu-prim" data-aceita disabled>Aceitar e entrar${ICONE.seta}</button>`}</div></div></div>`
    r.querySelector('[data-volta]')?.addEventListener('click', () => { i--; desenha() })
    r.querySelector('[data-vai]')?.addEventListener('click', () => { i++; desenha() })
    const caixa = r.querySelector<HTMLInputElement>('.tu-marcar input'), aceitar = r.querySelector<HTMLButtonElement>('[data-aceita]')
    caixa?.addEventListener('change', () => { if (aceitar) aceitar.disabled = !caixa.checked })
    aceitar?.addEventListener('click', () => o.aoAceitar(true))
    r.querySelector('[data-recusa]')?.addEventListener('click', o.aoRecusar)
    setTimeout(() => r.querySelector<HTMLElement>('.tu-etapa')?.focus(), 60)
  }
  const k1 = (k: number) => `<span>${k + 1}/4 · ${nomes[k]}</span>`
  desenha()
}

function confirmaRecusa(r: HTMLElement, app: AppTermo, sair: () => void) {
  const c = document.createElement('div'); c.className = 'tu-confirma'
  c.innerHTML = `<div class="tu-folha" role="alertdialog" aria-label="Sair sem aceitar"><h3>Sair sem aceitar?</h3><p style="color:var(--tu-suave);margin-top:8px">Sem o aceite, o ${esc(termo.apps[app])} não pode ser usado. Você sai da conta e pode voltar para aceitar quando quiser. Dúvidas sobre o termo: fale com o administrador do seu órgão.</p>
    <div class="tu-botoes"><button type="button" class="tu-sec" data-fica>Voltar ao termo</button><button type="button" class="tu-prim" data-sai>Sair da conta</button></div></div>`
  r.appendChild(c)
  c.querySelector<HTMLElement>('[data-fica]')!.addEventListener('click', () => c.remove())
  c.querySelector<HTMLElement>('[data-sai]')!.addEventListener('click', sair)
  setTimeout(() => c.querySelector<HTMLElement>('[data-fica]')?.focus(), 40)
}

/* ------------------------------------------------------------------ aceite */
const LOCAL = (uid: string) => `termo-aceito-${uid}`, PENDENTE = (uid: string) => `termo-pendente-${uid}`
const lerLocal = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const porLocal = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* sem armazenamento */ } }
const comPrazo = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, n) => setTimeout(() => n(new Error('prazo')), ms))])
/** Sem aceite não há tela: quem testa com robô (navegador automático) e o modo de demonstração passam direto, sem gravar nada. */
const semPortao = () => { try { return navigator.webdriver === true || new URLSearchParams(location.search).has('demo') } catch { return false } }

let aceiteVisto: Aceite | null = null
export const aceiteDaPessoa = () => aceiteVisto
/** Aceite que ainda vale: o de qualquer versão a partir da última mudança importante (dono 27/12 17h44: "Só em mudança importante"). */
const aindaVale = (v?: string | null) => Boolean(v && /^\d+(\.\d+)*$/.test(v) && !maior(termo.aceite_desde ?? termo.versao, v))
/** O aceite mais novo da pessoa. null = nunca aceitou; 'falhou' = não deu para ler (sem sinal, internet lenta), que não é a mesma coisa. */
async function maisNovo(uid: string, banco: Banco): Promise<Aceite | null | 'falhou'> {
  try {
    const l = Object.values((await comPrazo(banco.ler(`termo_aceites/${uid}`), 6000) as Record<string, Aceite> | null) ?? {}).filter((a) => a?.versao)
    const v = l.reduce<Aceite | null>((m, a) => (!m || maior(a.versao, m.versao) ? a : m), null)
    if (v) aceiteVisto = v
    return v
  } catch { return 'falhou' }
}
/** Lê o aceite guardado (para mostrar em #termo). */
export async function lerAceite(uid: string, banco: Banco): Promise<Aceite | null> { const v = await maisNovo(uid, banco); return v === 'falhou' ? null : v }

/**
 * Depois do login: resolve quando a pessoa tem um aceite que ainda vale (aindaVale) ou aceita agora. Se ela recusar, chama sair().
 * Se a leitura falhar, vale o que este aparelho já guardou: internet lenta não pede de novo o que a pessoa já aceitou.
 * Gravação que falhar (sem internet) fica guardada no aparelho e vai na próxima abertura, sem prender a pessoa.
 */
export async function exigirAceite(o: Banco & { app: AppTermo; uid: string; espelho: boolean; sair: () => void; desenho?: 'a' | 'b' | 'c' }): Promise<void> {
  if (!o.uid || o.espelho || semPortao()) return
  await buscarTermoDoAr()
  const k = chaveVersao(), caminho = `termo_aceites/${o.uid}/${k}`
  // aceite que ficou no aparelho sem internet: manda agora
  const pend = lerLocal(PENDENTE(o.uid))
  if (pend) { try { const d = JSON.parse(pend) as { k: string; dados: Aceite }; await comPrazo(o.gravar(`termo_aceites/${o.uid}/${d.k}`, d.dados), 6000); porLocal(PENDENTE(o.uid), null) } catch { /* tenta na próxima */ } }
  const noAparelho = aindaVale(lerLocal(LOCAL(o.uid)))
  let ja = await maisNovo(o.uid, o)
  if (ja === 'falhou' && !noAparelho) ja = await maisNovo(o.uid, o) // aparelho novo com internet ruim: mais uma tentativa antes de pedir
  if (ja === 'falhou') { if (noAparelho) return }
  else if (ja && aindaVale(ja.versao)) { porLocal(LOCAL(o.uid), ja.versao); porLocal(PENDENTE(o.uid), null); return }
  else if (noAparelho && lerLocal(PENDENTE(o.uid))) return
  return new Promise<void>((pronto) => {
    const desenho = o.desenho ?? DESENHO_ACEITE
    const { r, fechar } = camada(`tu-${desenho}`, 'Termo de uso e privacidade')
    const aceitar = async (leuTudo: boolean) => {
      const dados: Aceite = { versao: termo.versao, app: o.app, aparelho: aparelho(), leu_tudo: leuTudo }
      const botao = r.querySelector<HTMLButtonElement>('[data-aceita]'); if (botao) { botao.disabled = true; botao.textContent = 'Guardando o aceite…' }
      try { await comPrazo(o.gravar(caminho, dados), 8000); aceiteVisto = { ...dados, em: Date.now() } } catch { porLocal(PENDENTE(o.uid), JSON.stringify({ k, dados })) }
      porLocal(LOCAL(o.uid), termo.versao)
      fechar(); pronto()
    }
    const recusar = () => confirmaRecusa(r, o.app, () => { fechar(); o.sair() })
    if (desenho === 'a') cartao(r, o.app, { aoAceitar: aceitar, aoRecusar: recusar })
    else if (desenho === 'c') passos(r, o.app, { aoAceitar: aceitar, aoRecusar: recusar })
    else leitor(r, o.app, { aoAceitar: aceitar, aoRecusar: recusar })
  })
}

/* ------------------------------------------------------------------ #termo, sempre à mão */
let aberto: { fechar: () => void } | null = null
export function abrirTermo(app: AppTermo, voltar?: () => void) {
  if (aberto) return
  const { r, fechar } = camada('tu-b', 'Termo de uso e privacidade')
  const so = () => { aberto = null; fechar() }
  aberto = { fechar: so }
  const sai = () => { so(); voltar?.() }
  leitor(r, app, { aceite: aceiteVisto, aoFechar: sai })
  r.addEventListener('keydown', (e) => { if (e.key === 'Escape') sai() })
}
/** Liga o endereço #termo ao leitor. Chame uma vez ao abrir o app. Voltar do navegador também fecha. */
export function ligarRotaDoTermo(app: AppTermo, uid: () => string | null, banco?: Banco) {
  const volta = () => { if (location.hash.startsWith('#termo')) { if (history.length > 1) history.back(); else location.hash = '' } }
  const olha = async () => {
    if (location.hash.startsWith('#termo')) { const u = uid(); if (u && banco && !aceiteVisto) await lerAceite(u, banco); if (location.hash.startsWith('#termo')) abrirTermo(app, volta) }
    else aberto?.fechar()
  }
  addEventListener('hashchange', () => { void olha() }); void olha()
}

/* ------------------------------------------------------------------ antes de cada permissão */
const NOME_NAVEGADOR: Partial<Record<TipoPermissao, PermissionName>> = { microfone: 'microphone' as PermissionName, camera: 'camera' as PermissionName, localizacao: 'geolocation', notificacoes: 'notifications' }
async function estado(t: TipoPermissao): Promise<'granted' | 'denied' | 'prompt' | 'desconhecido'> {
  if (t === 'notificacoes' && typeof Notification !== 'undefined') return Notification.permission === 'default' ? 'prompt' : Notification.permission
  const n = NOME_NAVEGADOR[t]; if (!n || !navigator.permissions?.query) return 'desconhecido'
  try { return (await navigator.permissions.query({ name: n })).state } catch { return 'desconhecido' }
}
const EXPLICADA = (t: string) => `termo-perm-${t}`
type Resposta = 'continuar' | 'agora_nao'
/** O aviso em si: resolve com a escolha. "faz" roda DENTRO do toque em Continuar, para o aparelho aceitar o pedido. */
function avisoPermissao(app: AppTermo, tipos: TipoPermissao[], bloqueada: boolean, faz: () => void): Promise<Resposta> {
  return new Promise((pronto) => {
    const ps = tipos.map((t) => termo.permissoes[t]).filter(Boolean)
    const { r, fechar } = camada('tu-p', 'Antes de pedir acesso ao aparelho')
    const junta = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] ?? '')
    const PEDE: Record<string, string> = { microfone: 'o seu microfone', camera: 'a sua câmera', localizacao: 'a sua localização', notificacoes: 'licença para enviar notificações', tela: 'licença para mostrar a sua tela', ditado: 'o ditado por voz' }
    const AO: Record<string, string> = { microfone: 'ao microfone', camera: 'à câmera', localizacao: 'à localização', notificacoes: 'às notificações', tela: 'à tela', ditado: 'ao ditado por voz' }
    r.innerHTML = `<div class="tu-folha"><div class="tu-ic${tipos.length > 1 ? ' tu-dois' : ''}" aria-hidden="true">${tipos.map((t) => ICONE[t]).join('')}</div>
      <h3>${bloqueada ? `O acesso ${esc(junta(tipos.map((t) => AO[t])))} está bloqueado` : `O ${esc(termo.apps[app])} vai pedir ${esc(junta(tipos.map((t) => PEDE[t])))}`}</h3>
      ${ps.map((p) => `<p class="tu-para">${esc(p.para)}</p>`).join('')}
      <p class="tu-sub">${bloqueada ? 'O aparelho guardou um "não" para este app. Para usar esta função, libere nas configurações do aparelho ou do navegador.' : 'O aparelho vai perguntar em seguida. Se você negar, só esta função deixa de funcionar.'}</p>
      <div class="tu-botoes">${bloqueada ? '<button type="button" class="tu-prim" data-ok>Entendi</button>' : '<button type="button" class="tu-sec" data-nao>Agora não</button><button type="button" class="tu-prim" data-ok>Continuar</button>'}</div>
      <div class="tu-ref"><button type="button" class="tu-txt" data-termo>Ver no termo de uso</button></div></div>`
    const fim = (x: Resposta) => { fechar(); pronto(x) }
    r.querySelector('[data-ok]')!.addEventListener('click', () => { fechar(); try { faz() } finally { pronto('continuar') } })
    r.querySelector('[data-nao]')?.addEventListener('click', () => fim('agora_nao'))
    r.querySelector('[data-termo]')!.addEventListener('click', () => { fim('agora_nao'); location.hash = '#termo' })
    r.addEventListener('keydown', (e) => { if (e.key === 'Escape') fim('agora_nao') })
    r.addEventListener('click', (e) => { if (e.target === r) fim('agora_nao') })
    setTimeout(() => r.querySelector<HTMLElement>('[data-ok]')?.focus(), 40)
  })
}
const negado = () => new DOMException('A pessoa escolheu Agora não.', 'NotAllowedError')

let instalado = false
/**
 * Troca, uma vez só, as funções do navegador que pedem acesso ao aparelho. Qualquer botão do app, novo ou antigo, passa pelo aviso.
 * O aviso aparece quando o aparelho ainda vai perguntar (ou não diz), uma vez por versão do termo; quando a pessoa já liberou, não aparece.
 * O que ela escolheu fica em termo_permissoes/{uid}/{app}/{tipo} (fora do "Entrar como").
 */
export function instalarPermissoes(o: { app: AppTermo; uid: () => string | null; espelho: () => boolean; gravar: Banco['gravar'] }) {
  if (instalado || typeof window === 'undefined') return
  instalado = true
  const anota = (t: TipoPermissao, resposta: 'permitiu' | 'negou' | 'agora_nao') => {
    const u = o.uid(); if (!u || o.espelho() || semPortao()) return
    o.gravar(`termo_permissoes/${u}/${o.app}/${t}`, { versao: termo.versao, resposta }).catch(() => { /* sem internet: não prende a função */ })
  }
  /** decide se mostra o aviso; "chama" faz o pedido de verdade ao navegador */
  const antes = async <T>(tipos: TipoPermissao[], chama: () => Promise<T>): Promise<T> => {
    if (semPortao()) return chama()
    const est = await Promise.all(tipos.map(estado))
    if (est.every((e) => e === 'granted')) return chama()
    const bloqueada = est.some((e) => e === 'denied')
    const jaViu = tipos.every((t) => lerLocal(EXPLICADA(t)) === termo.versao)
    if (!bloqueada && jaViu && !est.includes('prompt')) return chama()
    let pedido: Promise<T> | null = null
    const r = await avisoPermissao(o.app, tipos, bloqueada, () => { pedido = chama() })
    tipos.forEach((t) => porLocal(EXPLICADA(t), termo.versao))
    if (r === 'agora_nao' || !pedido) { tipos.forEach((t) => anota(t, 'agora_nao')); throw negado() }
    try { const v = await (pedido as Promise<T>); tipos.forEach((t) => anota(t, 'permitiu')); return v } catch (e) { tipos.forEach((t) => anota(t, 'negou')); throw e }
  }
  const md = navigator.mediaDevices
  if (md?.getUserMedia) {
    const orig = md.getUserMedia.bind(md)
    md.getUserMedia = (c?: MediaStreamConstraints) => antes([...(c?.audio ? ['microfone' as const] : []), ...(c?.video ? ['camera' as const] : [])].length ? [...(c?.audio ? ['microfone' as const] : []), ...(c?.video ? ['camera' as const] : [])] : ['microfone'], () => orig(c))
  }
  if (md?.getDisplayMedia) { const orig = md.getDisplayMedia.bind(md); md.getDisplayMedia = (c?: DisplayMediaStreamOptions) => antes(['tela'], () => orig(c)) }
  const geo = navigator.geolocation
  if (geo) {
    const uma = geo.getCurrentPosition.bind(geo), segue = geo.watchPosition.bind(geo), para = geo.clearWatch.bind(geo)
    geo.getCurrentPosition = (ok, erro, op) => { antes(['localizacao'], () => new Promise<GeolocationPosition>((s, n) => uma(s, n, op))).then(ok, (e) => erro?.(e instanceof GeolocationPositionError ? e : { code: 1, message: String(e?.message ?? e), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError)) }
    // watchPosition devolve o número na hora: o número de verdade chega depois do aviso
    let proximo = -1; const ids = new Map<number, number | null>()
    geo.watchPosition = (ok, erro, op) => {
      const meu = proximo--; ids.set(meu, null)
      antes(['localizacao'], () => new Promise<void>((s) => { if (ids.has(meu)) ids.set(meu, segue((p) => { ok(p) }, (e) => erro?.(e), op)); s() })).catch((e) => erro?.({ code: 1, message: String(e?.message ?? e), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError))
      return meu
    }
    geo.clearWatch = (id) => { if (id < 0) { const real = ids.get(id); ids.delete(id); if (real != null) para(real) } else para(id) }
  }
  if (typeof Notification !== 'undefined' && Notification.requestPermission) {
    const orig = Notification.requestPermission.bind(Notification)
    Notification.requestPermission = ((cb?: NotificationPermissionCallback) => antes(['notificacoes'], () => orig()).then((v) => { cb?.(v); return v }, () => { cb?.('denied'); return 'denied' as NotificationPermission })) as typeof Notification.requestPermission
  }
  const W = window as unknown as { SpeechRecognition?: { prototype: { start: () => void } }; webkitSpeechRecognition?: { prototype: { start: () => void } } }
  for (const R of [W.SpeechRecognition, W.webkitSpeechRecognition]) {
    if (!R?.prototype?.start || (R.prototype.start as { tu?: boolean }).tu) continue
    const orig = R.prototype.start
    const novo = function (this: unknown) { const eu = this; antes(['ditado'], () => Promise.resolve(orig.call(eu))).catch(() => { (eu as { onerror?: (e: unknown) => void }).onerror?.({ error: 'not-allowed' }) }) } as () => void
    ;(novo as { tu?: boolean }).tu = true
    R.prototype.start = novo
  }
}
