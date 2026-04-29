// =============================================================
//  app.js — Bootstrap da aplicação
//
//  Responsabilidades:
//    1. Inicializar o tema (antes do render para evitar flash)
//    2. Abrir o banco de dados
//    3. Inicializar a navegação
//    4. Registrar o Service Worker
// =============================================================

import { initTheme, toggleTheme } from './theme.js'
import { initDatabase } from './db.js'
import { initNavigation } from './nav.js'
import { pedirPermissaoNotificacao, agendarNotificacoes } from './notificacoes.js'

// Modules are deferred by default — DOM is already ready here, no need for DOMContentLoaded

// Tema primeiro — evita flash de cor errada
initTheme()

document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme)

// Banco de dados e navegação
async function bootstrap() {
	await initDatabase()
	initNavigation()

	// Pede permissão e agenda lembretes para os remédios do dia
	await pedirPermissaoNotificacao()
	await agendarNotificacoes()
}

bootstrap()
