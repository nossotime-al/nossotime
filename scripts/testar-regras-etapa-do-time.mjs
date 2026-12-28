/*
 * Trava da etapa com as tarefas de cada responsável (dono 27/12 13h18), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-etapa-do-time.mjs"
 * Só o dono da tarefa conclui, e com justificativa; cada um escreve e aprova por si; texto mudado pede o aprovo de novo; etapa que passou não reabre.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed', IT = `${ORG}/itens/i1`
const gente = (nome, papel = 'destino') => ({ nome, papel, adicionado_por: 'ana', em: 1 })
// Ana é a chefe e criou; Bia e Pedro cuidam; Rui só acompanha; Lia vai entrar no lugar do Pedro; Zé está fora
const seed = {
  membros: Object.fromEntries([['ana', 'secretario'], ['bia', 'setor'], ['pedro', 'setor'], ['rui', 'setor'], ['lia', 'setor'], ['ze', 'setor']].map(([u, tipo]) => [u, { ativo: true, tipo, nome: u }])),
  itens: { i1: { titulo: 'Mutirão', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', criador: 'ana', criador_nome: 'Ana', prazo: 1_800_000_000_000, status: 'andamento', plano: { pid: 'm1', programa: 'p1' },
    responsaveis: { bia: 'Bia', pedro: 'Pedro' }, responsavel: 'bia', responsavel_nome: 'Bia, Pedro', participantes: { bia: gente('Bia'), pedro: gente('Pedro'), rui: gente('Rui', 'acompanha') },
    etapas: { cartoes: { c1: { titulo: 'Horários', ordem: 1, etapas: { a: { texto: 'Abrir a agenda', ordem: 1, de: 'bia' }, b: { texto: 'Fechar a escala', ordem: 2, de: 'pedro' }, v: { texto: 'Tarefa antiga', ordem: 3 } } } } } } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, mud, esperado) {
  const ok = await update(ref(app('a' + n++, quem), IT), mud).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const C = 'etapas/cartoes/c1', T = `${C}/etapas`, F = 'https://x/f.jpg'
const feito = (t, uid, prova) => ({ [`${T}/${t}/feito`]: { uid, nome: uid, em: 3, prova }, progresso: 33 }), nota = (t, uid, o) => ({ [`${T}/${t}/notas/n${n}`]: { uid, nome: uid, em: 2, ...o } })
const just = { texto: 'Agenda aberta em 3 unidades' }

await caso('Bia escreve na tarefa dela', 'bia', nota('a', 'bia', { texto: 'Já falei com duas' }), true)
await caso('Bia anexa mais uma foto', 'bia', nota('a', 'bia', { anexos: [{ url: F, nome: 'f', tipo: 'image/jpeg' }] }), true)
await caso('nota vazia', 'bia', nota('a', 'bia', {}), false)
await caso('Pedro escreve na tarefa da Bia', 'pedro', nota('a', 'pedro', { texto: 'oi oi' }), false)
await caso('Pedro escreve em nome da Bia', 'pedro', nota('a', 'bia', { texto: 'oi oi' }), false)
await caso('Pedro conclui a tarefa da Bia', 'pedro', feito('a', 'pedro', just), false)
await caso('Ana (chefe) conclui a tarefa da Bia', 'ana', feito('a', 'ana', just), false)
await caso('Bia conclui só com foto, sem justificativa', 'bia', feito('a', 'bia', { anexos: [{ url: F, nome: 'f', tipo: 'image/jpeg' }] }), false)
await caso('Bia conclui explicando', 'bia', feito('a', 'bia', just), true)
await caso('Pedro desfaz a conclusão da Bia', 'pedro', { [`${T}/a/feito`]: null }, false)
await caso('Bia desfaz a dela', 'bia', { [`${T}/a/feito`]: null }, true)
await caso('Bia conclui de novo', 'bia', feito('a', 'bia', just), true)
await caso('tarefa antiga, sem dono, qualquer um da equipe conclui', 'pedro', feito('v', 'pedro', just), true)
await caso('tarefa para quem não é responsável', 'bia', { [`${T}/x`]: { texto: 'Levar', ordem: 4, de: 'rui' } }, false)
await caso('Pedro põe mais uma tarefa dele', 'pedro', { [`${T}/p2`]: { texto: 'Reservar o transporte', ordem: 5, de: 'pedro', criado_por: 'pedro' } }, true)
await caso('troca: Lia entra no lugar do Pedro e herda as tarefas', 'ana', { responsaveis: { bia: 'Bia', lia: 'Lia' }, responsavel: 'bia', 'participantes/lia': gente('Lia'), 'participantes/pedro': null, [`${T}/b/de`]: 'lia', [`${T}/p2/de`]: 'lia' }, true)
await caso('Pedro, que saiu, não conclui mais', 'pedro', feito('b', 'pedro', just), false)
await caso('Lia conclui a primeira herdada', 'lia', feito('b', 'lia', just), true)
await caso('Lia conclui a última e a etapa fecha', 'lia', { ...feito('p2', 'lia', just), [`${C}/fechada`]: { em: 4, uid: 'lia' } }, true)
await caso('Lia reabre a etapa que passou', 'lia', { [`${C}/fechada`]: null }, false)

const P = { 'proxima/jeito': 'sugestao', 'proxima/em': 5, 'proxima/por': 'bia', 'proxima/por_nome': 'Bia' }, ideia = (t) => ({ texto: t, em: 5 })
await caso('Rui (só acompanha) começa a próxima etapa', 'rui', { ...P, 'proxima/ideias/rui': ideia('eu') }, false)
await caso('Zé (de fora) começa a próxima etapa', 'ze', { ...P, 'proxima/ideias/ze': ideia('eu') }, false)
await caso('Bia diz o que vai fazer', 'bia', { ...P, 'proxima/ideias/bia': ideia('publicar o calendário') }, true)
await caso('Bia diz pela Lia', 'bia', { 'proxima/ideias/lia': ideia('levar os aparelhos') }, false)
await caso('Lia diz a dela', 'lia', { 'proxima/ideias/lia': ideia('levar os aparelhos') }, true)
const prop = (v, t = 'Mutirão nos bairros') => ({ 'proxima/versao': v, 'proxima/titulo': t, 'proxima/tarefas': { t1: { de: 'bia', texto: 'Publicar o calendário', ordem: 1 }, t2: { de: 'lia', texto: 'Levar os aparelhos', ordem: 2 } }, 'proxima/aprovou': null })
await caso('a proposta é gravada', 'lia', prop(10), true)
await caso('Bia aprova pela Lia', 'bia', { 'proxima/aprovou/lia': 10 }, false)
await caso('Bia aprova uma versão que não é a da tela', 'bia', { 'proxima/aprovou/bia': 9 }, false)
await caso('Bia aprova', 'bia', { 'proxima/aprovou/bia': 10 }, true)
await caso('Lia muda uma tarefa sem mudar a versão', 'lia', { 'proxima/tarefas/t1/texto': 'Outra coisa' }, false)
await caso('Lia muda o título sem mudar a versão', 'lia', { 'proxima/titulo': 'Outra' }, false)
await caso('Lia muda o texto com versão nova', 'lia', { ...prop(11, 'Mutirão em 6 bairros'), 'proxima/aprovou': { lia: 11 } }, true)
await caso('Bia não aprova sem dizer por quê', 'bia', { 'proxima/nao': { uid: 'bia', nome: 'Bia', motivo: 'não', em: 6 } }, false)
await caso('Bia não aprova e explica', 'bia', { 'proxima/nao': { uid: 'bia', nome: 'Bia', motivo: 'Falta o bairro do Vergel', em: 6 } }, true)
await caso('Bia aprova por último e a etapa começa', 'bia', { proxima: null, 'etapas/fim': null, progresso: 60, 'etapas/cartoes/n11': { titulo: 'Mutirão em 6 bairros', ordem: 2, origem: { jeito: 'sugestao', em: 7 }, etapas: { t1: { texto: 'Publicar o calendário', ordem: 1, de: 'bia', criado_por: 'lia' }, t2: { texto: 'Levar os aparelhos', ordem: 2, de: 'lia', criado_por: 'lia' } } } }, true)
await caso('campo estranho na próxima etapa', 'bia', { ...P, 'proxima/aprovada': true }, false)
const sug = (uid, texto = 'Pedir os ônibus do sábado') => ({ em: 6, uid, nome: uid, texto })
await caso('Ana (chefe) manda uma sugestão para o projeto', 'ana', { 'sugestoes/s1': sug('ana') }, true)
await caso('Ana manda em nome da Bia', 'ana', { 'sugestoes/s2': sug('bia') }, false)
await caso('Bia (responsável) não manda sugestão do chefe', 'bia', { 'sugestoes/s2': sug('bia') }, false)
await caso('Zé (de fora) manda sugestão', 'ze', { 'sugestoes/s2': sug('ze') }, false)
await caso('sugestão vazia', 'ana', { 'sugestoes/s2': sug('ana', '') }, false)
await caso('Bia não muda o que o chefe escreveu', 'bia', { 'sugestoes/s1/texto': 'Outra' }, false)
await caso('Bia marca em nome da Lia', 'bia', { 'sugestoes/s1/pegou': { uid: 'lia', nome: 'Lia', em: 7 } }, false)
await caso('Bia leva a sugestão', 'bia', { 'sugestoes/s1/pegou': { uid: 'bia', nome: 'Bia', em: 7 } }, true)
await caso('Rui diz que o projeto terminou', 'rui', { 'etapas/fim': { em: 8, uid: 'rui', nome: 'Rui' } }, false)
await caso('Bia diz que o projeto terminou', 'bia', { 'etapas/fim': { em: 8, uid: 'bia', nome: 'Bia' } }, true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
