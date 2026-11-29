import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { registrarAplicativo } from './lib/alertas'
import { aplicarModelo } from './telas/Ajustes'
import './estilo.css'

aplicarModelo()
registrarAplicativo()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
