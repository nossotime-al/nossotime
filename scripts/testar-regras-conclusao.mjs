// Concluir a meta e o ciclo de cada chefe (dono 27/12): só o chefe conclui, muda ou reabre; o período no cargo só o Time ADM grava.
// Regras de verdade, no emulador:
//   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-conclusao.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const plano = { objetivo: 'Baixar a espera por exame', prazo: 9e12, por: 'gab', em: 1, estado: 'valendo' }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  timeadm_admins: { adm: { ativo: true } },
  instituicoes: { al: { config: { gabinete_org: 'gab' }, gabinete: { pref: true, aju: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, aju: { nome: 'J', tipo: 'gabinete_prefeito', ativo: true } }, planos: { g1: plano } },
    saude: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, gab: { nome: 'G', tipo: 'gabinete', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true } }, planos: { p1: plano, p2: plano, p3: { ...plano, estado: 'arquivado' } }, ciclos: { c0: { nome: 'Antigo', inicio: 1, fim: 5 } } },
    edu: { membros: { outro: { nome: 'O', tipo: 'secretario', ativo: true } } },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const ok = await f(app('a' + n++, quem)).then(() => true, () => false)
  if (ok !== esperado) falhas++
  console.log(ok === esperado ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const S = 'instituicoes/al/orgaos/saude', G = 'instituicoes/al/orgaos/gab'
const fim = (x = {}) => ({ estado: 'concluida', conclusao: { res: 'cumprida', quando: 2, em: 3, por: 'sec', quem: 'S', texto: 'De 90 para 28 dias.', desde: 1, prazo: 9, hoje: '28', alvo: 'meta 30', fotos: { f00: { url: 'https://x', em: 1 } }, ...x }, adiada: null })
await caso('o gabinete do Secretário não conclui', 'gab', (d) => update(ref(d, `${S}/planos/p1`), fim()), false)
await caso('o Servidor não conclui', 'serv', (d) => update(ref(d, `${S}/planos/p1`), fim()), false)
await caso('o Secretário de outra pasta não conclui', 'outro', (d) => update(ref(d, `${S}/planos/p1`), fim()), false)
await caso('concluir sem dizer o resultado não vale', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { estado: 'concluida' }), false)
await caso('resultado que não existe não vale', 'sec', (d) => update(ref(d, `${S}/planos/p1`), fim({ res: 'talvez' })), false)
await caso('o Secretário conclui a meta dele', 'sec', (d) => update(ref(d, `${S}/planos/p1`), fim()), true)
await caso('concluída, o gabinete não muda mais o texto', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { 'conclusao/texto': 'outro' }), false)
await caso('concluída, o gabinete não apaga', 'gab', (d) => set(ref(d, `${S}/planos/p1`), null), false)
await caso('concluída, o gabinete não reabre', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { estado: 'valendo', conclusao: null }), false)
await caso('o Secretário muda como terminou', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { conclusao: fim({ res: 'parte' }).conclusao }), true)
await caso('concluída não fica sem o resultado', 'sec', (d) => set(ref(d, `${S}/planos/p1/conclusao`), null), false)
await caso('o Secretário reabre', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { estado: 'valendo', conclusao: null }), true)
await caso('o gabinete segue mudando a meta em andamento', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { prazo: 8e12 }), true)
await caso('o gabinete não escreve a conclusão por fora', 'gab', (d) => update(ref(d, `${S}/planos/p2`), { conclusao: fim().conclusao }), false)
await caso('o Prefeito conclui a do Gabinete', 'pref', (d) => update(ref(d, `${G}/planos/g1`), fim({ por: 'pref' })), true)
await caso('o Prefeito muda a de uma secretaria', 'pref', (d) => update(ref(d, `${S}/planos/p2`), fim({ por: 'pref' })), true)
await caso('a equipe do Prefeito não reabre a dele', 'aju', (d) => update(ref(d, `${G}/planos/g1`), { estado: 'valendo', conclusao: null }), false)
const fase = { 'fases/f1': { ...fim().conclusao, n: 1 }, prazo: 9e12, adiada: null }
await caso('o gabinete não abre a fase 2', 'gab', (d) => update(ref(d, `${S}/planos/p1`), fase), false)
await caso('o Secretário abre a fase 2', 'sec', (d) => update(ref(d, `${S}/planos/p1`), fase), true)
await caso('o gabinete não apaga as fases que passaram', 'gab', (d) => set(ref(d, `${S}/planos/p1/fases`), null), false)
await caso('o gabinete segue trabalhando na fase 2', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { prazo: 8e12 }), true)
const an = { em: 5, por: 'sec', quem: 'S', deu: ['A agenda à noite'], mudar: ['Abrir mais uma noite'], porque: 'Faltou transporte.', esforco: 'Todos entregaram.', frase: 'dias a menos de espera' }
await caso('o Secretário guarda a análise da meta', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { analise: an }), true)
await caso('o gabinete não guarda a análise', 'gab', (d) => update(ref(d, `${S}/planos/p2`), { analise: an }), false)
await caso('o gabinete não muda o texto da análise', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { 'analise/esforco': 'outro' }), false)
await caso('o Servidor não muda a análise', 'serv', (d) => update(ref(d, `${S}/planos/p1`), { 'analise/esforco': 'outro' }), false)
await caso('o Secretário muda a análise', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { 'analise/mudar': ['Outra coisa'], 'analise/mudou': 6 }), true)
await caso('campo estranho na análise', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { 'analise/nota': 10 }), false)
await caso('texto comprido demais na análise', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { 'analise/porque': 'x'.repeat(601) }), false)
await caso('o Secretário muda o texto da apresentação', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { 'apresentacao/capa': { a: 'Menos espera', b: 'De 90 para 48' } }), true)
await caso('o gabinete não muda a apresentação', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { 'apresentacao/capa/a': 'outro' }), false)
await caso('o gabinete segue mudando a meta com análise', 'gab', (d) => update(ref(d, `${S}/planos/p1`), { prazo: 7e12 }), true)
await caso('o Secretário apaga a análise', 'sec', (d) => update(ref(d, `${S}/planos/p1`), { analise: null }), true)
const livro = (por, x = {}) => ({ em: 5, por, lugar: 'Cidade', frase: 'metas cumpridas', palavra: 'Quando começamos.', escolha: { p1: false, 'p2~f1': true }, ...x })
await caso('o Secretário guarda o livro da gestão', 'sec', (d) => set(ref(d, `${S}/livros/todos_2026`), livro('sec')), true)
await caso('o Prefeito guarda o livro dele', 'pref', (d) => set(ref(d, `${G}/livros/c0_tudo`), livro('pref')), true)
await caso('o gabinete vê o livro', 'gab', (d) => get(ref(d, `${S}/livros/todos_2026`)), true)
await caso('o gabinete não muda o livro', 'gab', (d) => set(ref(d, `${S}/livros/todos_2026`), livro('gab')), false)
await caso('o Servidor não vê o livro', 'serv', (d) => get(ref(d, `${S}/livros/todos_2026`)), false)
await caso('guardar o livro em nome de outro', 'sec', (d) => set(ref(d, `${S}/livros/todos_2026`), livro('pref')), false)
await caso('campo estranho no livro', 'sec', (d) => set(ref(d, `${S}/livros/todos_2026`), livro('sec', { nota: 1 })), false)
const filme = (por, x = {}) => ({ em: 5, por, metas: { p1: false }, fotos: { f12: false }, textos: { p1: { a: 'A UBS abriu as portas', b: 'Saúde, março de 2026' } }, ...x })
await caso('o Secretário guarda o filme da gestão', 'sec', (d) => set(ref(d, `${S}/filmes/todos_2026`), filme('sec')), true)
await caso('o Prefeito guarda o filme dele', 'pref', (d) => set(ref(d, `${G}/filmes/c0_tudo`), filme('pref')), true)
await caso('o gabinete vê o filme', 'gab', (d) => get(ref(d, `${S}/filmes/todos_2026`)), true)
await caso('o gabinete não muda o filme', 'gab', (d) => set(ref(d, `${S}/filmes/todos_2026`), filme('gab')), false)
await caso('o Servidor não vê o filme', 'serv', (d) => get(ref(d, `${S}/filmes/todos_2026`)), false)
await caso('guardar o filme em nome de outro', 'sec', (d) => set(ref(d, `${S}/filmes/todos_2026`), filme('pref')), false)
await caso('frase comprida demais no filme', 'sec', (d) => set(ref(d, `${S}/filmes/todos_2026`), filme('sec', { textos: { p1: { a: 'a'.repeat(121), b: '' } } })), false)
await caso('o Secretário vê os períodos da pasta', 'sec', (d) => get(ref(d, `${S}/ciclos`)), true)
await caso('o Servidor não vê os períodos', 'serv', (d) => get(ref(d, `${S}/ciclos`)), false)
await caso('o Secretário não muda o próprio período', 'sec', (d) => set(ref(d, `${S}/ciclos/c1`), { nome: 'S', inicio: 1 }), false)
await caso('o Time ADM grava o período', 'adm', (d) => set(ref(d, `${S}/ciclos/c1`), { uid: 'sec', nome: 'S', tipo: 'secretario', inicio: 5 }), true)
await caso('período que termina antes de começar não vale', 'adm', (d) => set(ref(d, `${S}/ciclos/c2`), { nome: 'S', inicio: 5, fim: 2 }), false)
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
