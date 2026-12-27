/* Dono 11/12: manda um aviso ao dono no celular e no WhatsApp do Nosso Time (modelo aviso_trabalho: "Sua tarefa {título}
   foi atualizada. Status atual: {detalhes}"). Usado pelos rodar.js do GitHub Actions. O registro do Actions é público:
   só escreve contagens e o código de erro da Meta, nunca telefone ou texto. */
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')
const DONO = 'bene.jr84@gmail.com'
// A Meta não aceita quebra de linha nem tabulação dentro dos campos do modelo.
const limpo = (t) => String(t || '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, ' ').trim()

async function avisarDono(titulo, detalhes, tag = 'erros-resumo') {
  const dono = await admin.auth().getUserByEmail(DONO)
  titulo = limpo(titulo).slice(0, 200)
  detalhes = limpo(detalhes).slice(0, 900) || '-'
  const lista = Object.entries(await tokensDe(dono.uid)).filter(([, t]) => t && t.token)
  if (lista.length) {
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token), data: semInglesDados({ titulo: '🤖 ' + titulo, texto: detalhes.slice(0, 300), url: './', tag }),
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    }).catch(() => null)
    console.log(`celular: ${r ? r.successCount : 0} de ${lista.length} aparelhos`)
  } else console.log('celular: nenhum aparelho com aviso ligado')
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  if (!WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) { console.log('WhatsApp: faltam as chaves do WhatsApp nos segredos'); await anotar(titulo, false); return false }
  // dono 15/12: primeiro o celular que ele pôs em Configurações › Avisos dos robôs; sem ele, o da entrada em 2 etapas
  const fone = (await celularDosAvisos()) ||
    ((dono.multiFactor && dono.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber)?.phoneNumber || dono.phoneNumber || ''
  if (!fone) { console.log('WhatsApp: a conta do dono não tem celular cadastrado'); await anotar(titulo, false); return false }
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
      template: { name: process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: [titulo, detalhes].map((text) => ({ type: 'text', text: semIngles(text) })) }] } }),
  })
  const j = await r.json().catch(() => ({}))
  if (r.ok) console.log(`WhatsApp: aceito pela Meta (celular terminado em ${fone.slice(-4)})`)
  else console.log(`WhatsApp: recusado pela Meta, código ${j.error?.code ?? r.status}${j.error?.error_data?.details ? ` (${j.error.error_data.details})` : ''}`)
  await anotar(titulo, r.ok)
  return r.ok
}
/** dono 15/12: celular de dono_avisos/whatsapp (o banco só aceita +55 DDD 9 NNNN-NNNN). Erro de leitura não impede o aviso. */
const CELULAR = /^\+55\d{2}9\d{8}$/
async function celularDosAvisos() {
  try {
    const v = (await admin.database().ref('dono_avisos/whatsapp').get()).val()
    return typeof v === 'string' && CELULAR.test(v) ? v : ''
  } catch (e) { console.log('WhatsApp: não leu o celular dos avisos (' + (e.code || 'erro') + ')'); return '' }
}
/** dono 15/12: o último aviso aparece em Configurações › Avisos dos robôs. Só título, hora e se a Meta aceitou. */
async function anotar(titulo, ok) {
  try { await admin.database().ref('dono_avisos/ultimo').set({ em: Date.now(), titulo: String(titulo).slice(0, 120), ok: ok === true }) } catch { /* não impede o aviso */ }
}
/** Dono 11/12: o aviso vem em português simples (o que deu errado e se atrapalha o uso), sem texto técnico em inglês. */
function explicar(codigo = '', detalhe = '') {
  const c = String(codigo).replace(/^[A-Z]+-/, '')
  const d = String(detalhe)
  if (/Content Security Policy/i.test(d)) return 'a trava de segurança do site bloqueia um pequeno código da página. Não atrapalha o uso'
  if (/permission[_ ]denied|PERMISSAO/i.test(c + d)) return 'o app tentou ler ou gravar um dado sem permissão. A tela pode ficar vazia ou não salvar'
  if (/quota|resource-exhausted/i.test(d)) return 'o servidor atingiu um limite de uso. Algumas telas podem não carregar'
  if (/network|offline|Failed to fetch/i.test(d)) return 'falhou a conexão com o servidor naquela hora'
  if (/chunk|dynamically imported module|preload/i.test(d)) return 'uma parte da tela não carregou depois de uma atualização do site'
  const mapa = {
    'ERRO-JS': 'a tela deu erro de programação e pode ter travado',
    'ERRO-FIREBASE': 'o app deu erro ao falar com o banco de dados',
    'ERRO-CONSOLE': 'o app registrou um erro ao abrir a tela',
    'TELA-VAZIA': 'a tela abriu em branco',
    'CORTE-LATERAL': 'o conteúdo passa da largura do celular',
    'CORTE-LATERAL-320': 'num celular pequeno, o conteúdo passa da largura da tela',
    'ABA-NAO-ABRE': 'a aba não abre quando toca nela',
    'TELA-QUEBROU': 'depois de um toque, a tela caiu no aviso "A tela não abriu direito"',
    'PEDIDO-FALHOU': 'um pedido ao servidor falhou',
    'LOGIN-RECUSADO': 'a conta de teste não conseguiu entrar',
    'LOGIN-2-ETAPAS': 'a conta de teste parou no código das 2 etapas',
    'SEM-TELA-DE-ENTRADA': 'a tela de entrada não apareceu',
    'ROBO-TRAVOU': 'o robô não conseguiu abrir a tela até o fim',
    'BOTAO-NAO-ABRE': 'tocar no botão não abre nada',
    'TOQUE-SEM-EFEITO': 'tocar ali não faz nada na tela',
    'NAO-DA-PARA-TOCAR': 'o robô não conseguiu tocar ali, algo cobre ou trava o botão',
    console: 'o app registrou um erro para um usuário',
    bloqueio: 'a trava de segurança do site bloqueou algo para um usuário',
    tela: 'a tela deu erro para um usuário e pode ter travado',
    bloco: 'uma parte da tela deu erro para um usuário',
    js: 'o app deu erro de programação para um usuário',
    promessa: 'uma ação do app falhou para um usuário',
    carregar: 'uma parte do app não carregou para um usuário',
  }
  // 11/12: o vigia dos sites (gcp/vigia.mjs) já escreve o detalhe em português simples
  if (/^VIGIA-/.test(codigo)) return limpo(d).slice(0, 200)
  // 13/12: tipo "carga" da sentinela = um arquivo da página (imagem, estilo, código) não carregou no aparelho de alguém
  if (codigo === 'carga') {
    if (/^não carregou: img\b/i.test(d)) return 'uma imagem (brasão ou foto) não carregou no aparelho de um usuário, quase sempre internet fraca. A tela continua funcionando'
    if (/^não carregou: link\b/i.test(d)) return 'um arquivo de aparência não carregou no aparelho de um usuário, quase sempre internet fraca. A tela continua funcionando'
    if (/^não carregou: script\b/i.test(d)) return 'um código de fora do site (por exemplo o do Google) não carregou no aparelho de um usuário. A tela continua aberta'
    return 'uma parte do app não carregou no aparelho de um usuário'
  }
  if (/^HTTP-\d+/.test(c)) return 'o servidor respondeu com erro ao abrir um dado ou arquivo da tela'
  if (c === 'BOTAO-NAO-ABRE' || c === 'TOQUE-SEM-EFEITO') { const n = (d.match(/"([^"]+)"/) || [])[1]; if (n) return c === 'BOTAO-NAO-ABRE' ? `tocar em "${limpo(n).slice(0, 40)}" não abre nada` : `tocar em "${limpo(n).slice(0, 40)}" não faz nada` }
  if (c === 'MENSAGEM-ERRO') return `a tela mostrou a mensagem de erro "${limpo(d).slice(0, 80)}"`
  return mapa[c] || mapa[codigo] || 'deu um erro técnico na tela'
}
/** 13/12: o Time ADM não tem endereço por tela, então "/" é qualquer tela do app, não só a inicial */
const ondeErro = (tela) => (!tela || tela === '/' ? 'uma tela do app' : `tela ${tela}`)
module.exports = { avisarDono, limpo, explicar, ondeErro }
