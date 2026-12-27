/*
 * Sobras de metas e projetos apagados (dono 27/12: "quando você exclui a Meta e qualquer projeto que tenha dentro dessa Meta,
 * tudo que era relacionado a ela também tem que ser excluído").
 * Só LÊ o banco. Não apaga nem muda nada. Conta, por cliente, o que ficou para trás de meta ou projeto que já foi apagado.
 * O repositório é público: o registro só mostra contagens. A lista com nomes e datas sai cifrada com a chave SOBRAS_CHAVE
 * (só quem tem a chave privada lê).
 * Uso: node functions/sobras-meta.js   (precisa do segredo FIREBASE_CONTA)
 */
const crypto = require('crypto')
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const dia = (t) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-')
const lista = (v) => Object.entries(v || {}).filter(([, x]) => x && typeof x === 'object')

;(async () => {
  const tudo = {}
  for (const c of Object.values((await db.ref('timeadm/clientes').get()).val() || {})) if (c && c.id) tudo[require('./coleta').instituicaoDe(c)] = true
  const relatorio = []
  const total = {}
  const somar = (k, n = 1) => { total[k] = (total[k] || 0) + n }
  for (const inst of Object.keys(tudo)) {
    const orgs = (await db.ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
    // ids de itens vivos em toda a instituição (projeto pode morar em outra secretaria)
    const vivos = new Set(), naLixeira = new Map()
    for (const o of Object.values(orgs)) {
      for (const id of Object.keys(o?.itens || {})) vivos.add(id)
      for (const [k, x] of lista(o?.lixeira)) if (k.startsWith('item_')) naLixeira.set(k.slice(5), x)
    }
    for (const [org, o] of Object.entries(orgs)) {
      if (!o || typeof o !== 'object') continue
      const planos = Object.fromEntries(lista(o.planos))
      const apagada = (pid) => { const p = planos[pid]; return !p || (p.estado === 'arquivado' && !p.para) }
      const reunVivas = new Set(Object.keys(o.reunioes || {}))
      const r = { inst, org, metas_apagadas: [], reunioes_da_meta: [], reunioes_com_projeto_apagado: [], projetos_de_meta_apagada: [], comandos_de_reuniao_apagada: [], caixa: 0, riscos: [], promessas: 0, ligacoes_no_plano: 0, avisos: 0, lixeira_vencida: 0 }
      for (const [pid, p] of Object.entries(planos)) if (p.estado === 'arquivado' && !p.para) r.metas_apagadas.push({ id: pid, nome: String(p.objetivo || '').slice(0, 160), prazo: dia(p.prazo), criada: dia(p.em) })
      for (const [id, x] of lista(o.reunioes)) {
        if (x.meta && apagada(x.meta)) r.reunioes_da_meta.push({ id, assunto: String(x.assunto || '').slice(0, 160), quando: dia(x.quando), situacao: x.status, tem_ata: Boolean(x.ata), meta: planos[x.meta]?.objetivo ? String(planos[x.meta].objetivo).slice(0, 120) : '(meta não existe mais)', convidados: Object.keys(x.participantes || {}).length })
        else {
          const sem = (Array.isArray(x.assuntos) ? x.assuntos : Object.values(x.assuntos || {})).filter((a) => a && a.item && !vivos.has(a.item))
          if (sem.length) r.reunioes_com_projeto_apagado.push({ id, assunto: String(x.assunto || '').slice(0, 160), quando: dia(x.quando), situacao: x.status, projetos_apagados_na_pauta: sem.length, pauta_total: (Array.isArray(x.assuntos) ? x.assuntos : Object.values(x.assuntos || {})).length })
        }
      }
      for (const [id, x] of lista(o.itens)) {
        if (x.plano?.pid && apagada(x.plano.pid)) r.projetos_de_meta_apagada.push({ id, titulo: String(x.titulo || '').slice(0, 160), situacao: x.status, prazo: dia(x.prazo), meta: planos[x.plano.pid]?.objetivo ? String(planos[x.plano.pid].objetivo).slice(0, 120) : '(meta não existe mais)' })
        const dr = x.da_reuniao
        if (dr?.id && !reunVivas.has(dr.id) && (o.lixeira || {})[`reuniao_${dr.id}`]) r.comandos_de_reuniao_apagada.push({ id, titulo: String(x.titulo || '').slice(0, 160), situacao: x.status, reuniao: String(dr.assunto || '').slice(0, 120) })
      }
      for (const [, c] of Object.entries(o.caixa || {})) for (const id of Object.keys(c || {})) if (!vivos.has(id) && naLixeira.has(id)) r.caixa++
      for (const id of Object.keys(o.riscos || {})) if (!vivos.has(id) && (naLixeira.has(id) || /^-/.test(id))) r.riscos.push({ id, titulo: String(naLixeira.get(id)?.titulo || '(projeto não existe mais)').slice(0, 120) })
      for (const [, p] of lista(o.promessas)) for (const id of Object.keys(p.itens || {})) if (!vivos.has(id)) r.promessas++
      for (const [, p] of Object.entries(planos)) for (const g of Object.values(p.programas || {})) for (const id of Object.keys(g?.itens || {})) if (!vivos.has(id)) r.ligacoes_no_plano++
      for (const [, av] of Object.entries(o.avisos || {})) for (const a of Object.values(av || {})) if (a && ((a.item && !vivos.has(a.item) && naLixeira.has(a.item)) || (a.reuniao && !reunVivas.has(a.reuniao) && (o.lixeira || {})[`reuniao_${a.reuniao}`]))) r.avisos++
      for (const [, x] of lista(o.lixeira)) if (Number(x.excluido_em) < Date.now() - 30 * 864e5) r.lixeira_vencida++
      const n = r.metas_apagadas.length + r.reunioes_da_meta.length + r.reunioes_com_projeto_apagado.length + r.projetos_de_meta_apagada.length + r.comandos_de_reuniao_apagada.length + r.caixa + r.riscos.length + r.promessas + r.ligacoes_no_plano + r.avisos + r.lixeira_vencida
      if (!n) continue
      relatorio.push(r)
      for (const k of ['metas_apagadas', 'reunioes_da_meta', 'reunioes_com_projeto_apagado', 'projetos_de_meta_apagada', 'comandos_de_reuniao_apagada', 'riscos']) somar(k, r[k].length)
      for (const k of ['caixa', 'promessas', 'ligacoes_no_plano', 'avisos', 'lixeira_vencida']) somar(k, r[k])
    }
  }
  console.log('Contagem (todos os clientes):', JSON.stringify(total))
  const pub = process.env.SOBRAS_CHAVE
  if (!pub) return
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', k, iv)
  const corpo = Buffer.concat([c.update(JSON.stringify(relatorio)), c.final()])
  const chave = crypto.publicEncrypt({ key: pub, oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, k)
  console.log('CIFRADO ' + Buffer.concat([iv, c.getAuthTag()]).toString('base64') + '.' + chave.toString('base64') + '.' + corpo.toString('base64'))
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
