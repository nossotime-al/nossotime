import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Protecao } from './Protecao'
import { registrarAplicativo } from './lib/alertas'
import { aplicarModelo } from './telas/Ajustes'
import { aplicarLayoutPainel } from './lib/layoutPainel'
import { auth } from './lib/firebase'
import { sairPorInatividade } from './lib/inatividade'
import { entrarComPasse } from './lib/passe'
import './estilo.css'

aplicarModelo()
aplicarLayoutPainel()
registrarAplicativo()
void entrarComPasse()
sairPorInatividade(auth, 8)
createRoot(document.getElementById('root')!).render(<StrictMode><Protecao><App /></Protecao></StrictMode>)
