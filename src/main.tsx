// primeiro de tudo: aba aberta pelo Time ADM como outra pessoa (login e escolhas só desta aba)
import './lib/espelhoAba'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Protecao } from './Protecao'
import { registrarAplicativo } from './lib/alertas'
import { aplicarAparencia } from './lib/aparencia'
import { abrirNoEstilo } from './lib/estilo'
import { aplicarLayoutPainel } from './lib/layoutPainel'
import { auth, db, ORG } from './lib/firebase'
import { ligarSentinela } from './lib/sentinela'
import { sairPorInatividade } from './lib/inatividade'
import { entrarComPasse } from './lib/passe'
import { chegouDoMuse } from './lib/muse'
import { montarFaixaEspelho } from './telas/FaixaEspelho'
import { ligarSemVideo } from './lib/semVideo'
import { ligarTermo } from './termo/ligar'
import { entregarArquivo } from './lib/entregarArquivo'
import { ligarAnexoSeguro } from './lib/anexoSeguro'
import { ligarTelaNoLugar } from './lib/telaNoLugar'
import './estilo.css'
import './aparencias.css'
import './cores-escolhidas.css'
import './selo-cobrado.css'
import './cartoes.css'
import './estilo-novo.css'
import './estilo-novo-funcoes.css'
import './cores-nitidas.css'
import './estilos-oito.css'
import './estilos-dez.css'
import './cartoes-no-estilo.css'
import './telas/barra-dos-dados.css'
import './telas/barra-do-pente.css'

// dono 27/12: anexo só abre para quem pode ver (o servidor confere o crachá antes de entregar)
ligarAnexoSeguro(async () => { await auth.authStateReady(); return auth.currentUser ? auth.currentUser.getIdToken() : null }, { baixar: (b, nome) => entregarArquivo(b, nome) })
// dono 27/12: nenhum anexo aceita vídeo, em nenhum aparelho
ligarSemVideo()
// dono 28/12: a barra de baixo e o topo voltam para o lugar quando o teclado do celular fecha
ligarTelaNoLugar()
ligarSentinela({ app: 'NT', db, auth, org: () => ORG })
// dono 27/12: antes de o aparelho pedir microfone, câmera, localização, notificações ou a tela, o app explica para que serve
ligarTermo()
aplicarAparencia()
abrirNoEstilo()
aplicarLayoutPainel()
registrarAplicativo()
void entrarComPasse()
chegouDoMuse()
sairPorInatividade(auth, 8)
createRoot(document.getElementById('root')!).render(<StrictMode><Protecao><App /></Protecao></StrictMode>)
montarFaixaEspelho()
