// Trava do anexo (dono 27/12: "Publicar e corrigir"; toda correção vai com trava para o erro não voltar).
// O anexo de um cliente não pode abrir para outro. Confere que:
//  1. o app liga o módulo anexoSeguro antes da primeira tela (é ele que pede o arquivo ao servidor com o crachá);
//  2. nenhum envio novo de anexo grava link com chave (getDownloadURL) — só a foto do perfil e a logo, que não são anexos;
//  3. (Nosso Time) as regras do Storage não deixam ninguém além do dono abrir anexo direto pelo endereço, e a decisão do
//     servidor barra pessoa de outro cliente (functions/testar-anexo.js).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

export function conferirAnexo(raiz, { modulo, mains, permitidos = [], regras = null, testeServidor = null }) {
  const p = []
  const ler = (c) => readFileSync(join(raiz, c), 'utf8')
  if (!existsSync(join(raiz, modulo))) p.push(`sumiu ${modulo}`)
  else {
    const m = ler(modulo)
    for (const [k, re] of [['servidor', /URL_ANEXO = 'https:\/\/us-central1-timeoperacao-eb6d2\.cloudfunctions\.net\/anexoSeguro'/], ['fetch', /window\.fetch = /], ['foto e áudio', /Element\.prototype\.setAttribute = /], ['toque no link', /document\.addEventListener\('click'/], ['janela', /window\.open = /], ['fundo de cartão', /backgroundImage/]])
      if (!re.test(m)) p.push(`o módulo de anexo perdeu a parte de ${k}`)
  }
  for (const c of mains) {
    const t = existsSync(join(raiz, c)) ? ler(c) : ''
    const a = t.indexOf('ligarAnexoSeguro('), b = t.indexOf('createRoot(')
    if (a < 0 || (b >= 0 && a > b)) p.push(`${c} não liga o anexo seguro antes da primeira tela`)
  }
  const andar = (d) => readdirSync(join(raiz, d)).flatMap((f) => { const c = `${d}/${f}`; return statSync(join(raiz, c)).isDirectory() ? andar(c) : /\.(ts|tsx)$/.test(f) ? [c] : [] })
  for (const c of andar('src')) if (/getDownloadURL\(/.test(ler(c)) && !permitidos.includes(c)) p.push(`${c} voltou a gravar link de anexo com chave (use enderecoSemChave)`)
  if (regras) {
    const r = ler(regras)
    const bloco = (inicio) => { const i = r.indexOf(inicio); if (i < 0) return ''; const a = r.indexOf('{\n', i); return r.slice(a, r.indexOf('\n    }', a)) }
    for (const m of ['match /orgaos/{orgao}/formularios/{form}/{id}/{arquivo}', 'match /orgaos/{orgao}/{allPaths=**}', 'match /nossotime/{inst}/{org}/{pasta}/{allPaths=**}']) {
      const b = bloco(m)
      if (!b) p.push(`sumiu a regra ${m}`)
      else if (!/allow get: if dono\(\)/.test(b) || /allow (get|read)[^;]*request\.auth != null/.test(b)) p.push(`a regra ${m} voltou a deixar abrir o anexo direto`)
    }
  }
  if (testeServidor) {
    const s = spawnSync(process.execPath, [join(raiz, testeServidor)], { encoding: 'utf8' })
    if (s.status !== 0) p.push(`o servidor deixou pessoa de outro cliente abrir anexo: ${(s.stderr || s.stdout).split('\n').filter((l) => l.startsWith('FALHOU')).join('; ')}`)
  }
  return p
}
