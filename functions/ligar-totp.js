/*
 * Dono 13/12 ("Coloque por código autenticador tbm"): liga no projeto Firebase a segunda etapa por app autenticador
 * (Google Authenticator, Microsoft Authenticator e outros, código de 6 números que muda a cada 30 segundos).
 * O Firebase só liga isso por programa (não tem botão no console). Roda na publicação do código da segunda etapa
 * (functions/publicar-codigo.sh). Não mexe no que já está ligado: só acrescenta o app se ainda não estiver.
 * O registro é público: só escreve se ligou ou se já estava ligado.
 */
const admin = require('firebase-admin')

const QUER = { state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } } // aceita 30 s antes e depois (relógio do celular)

/** Monta a configuração nova a partir da atual, sem tirar nada. Devolve null quando já está como deve. */
function configuracaoNova(atual) {
  const mfa = (atual && atual.multiFactorConfig) || {}
  const outros = (mfa.providerConfigs || []).filter((p) => !p.totpProviderConfig)
  const totp = (mfa.providerConfigs || []).find((p) => p.totpProviderConfig)
  if (mfa.state === 'ENABLED' && totp && totp.state === 'ENABLED') return null
  return {
    multiFactorConfig: {
      state: 'ENABLED',
      // o WhatsApp das 2 etapas fica guardado como fator "celular": ele tem que seguir ligado para a senha sozinha não entrar
      factorIds: Array.from(new Set([...(mfa.factorIds || []), 'phone'])),
      providerConfigs: [...outros, QUER],
    },
  }
}

async function main() {
  if (!admin.apps.length) admin.initializeApp({ projectId: 'timeoperacao-eb6d2' })
  const pc = admin.auth().projectConfigManager()
  const nova = configuracaoNova(await pc.getProjectConfig())
  if (!nova) { console.log('App autenticador: já estava ligado'); return }
  await pc.updateProjectConfig(nova)
  if (configuracaoNova(await pc.getProjectConfig())) throw new Error('App autenticador: o Firebase não guardou a mudança')
  console.log('App autenticador: ligado')
}

module.exports = { configuracaoNova }
if (require.main === module) main().catch((e) => { console.error('App autenticador: falhou', e && e.code ? e.code : ''); process.exit(1) })
