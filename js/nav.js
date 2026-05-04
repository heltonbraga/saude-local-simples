// =============================================================
//  nav.js — Navegação SPA simples entre views
//
//  Cada view é uma <section id="view-*"> dentro de <main>.
//  Para registrar um hook de entrada em uma view, adicione
//  uma entrada em ON_ENTER abaixo.
// =============================================================

import { onEnterRemedios }   from './remedios.js'
import { onEnterMedicoes }   from './medicoes.js'
import { onEnterCalendario } from './calendario.js'
import { onEnterMedicos }    from './medicos.js'
import { onEnterExames }     from './exames.js'
import { onEnterArquivo }    from './arquivo.js'
import { onEnterAcompanhamento } from './acompanhamento.js'

/** Mapa de callbacks executados ao entrar em cada view. */
const ON_ENTER = {
	'view-remedios':        onEnterRemedios,
	'view-medicoes':        onEnterMedicoes,
	'view-calendario':      onEnterCalendario,
	'view-medicos':         onEnterMedicos,
	'view-exames':          onEnterExames,
	'view-arquivo':         onEnterArquivo,
	// view-acompanhamento é tratada separadamente via navigateToAcompanhamento
}

let _currentView = 'view-home'

export function getCurrentView() {
	return _currentView
}

/** Configura os listeners de navegação. Chamado uma vez no bootstrap. */
export function initNavigation() {
	document.querySelectorAll('.nav-card[data-view]').forEach((card) => {
		card.addEventListener('click', () => {
			const target = card.dataset.view
			if (target) navigateTo(target)
		})
	})

	document.getElementById('btn-back').addEventListener('click', () => navigateTo('view-home'))
}

/**
 * Navega para a view indicada, escondendo todas as outras.
 * @param {string} viewId — id da <section> de destino
 */
export function navigateTo(viewId) {
	document.querySelectorAll('main > section').forEach((s) => {
		s.hidden = s.id !== viewId
	})

	document.getElementById('btn-back').hidden = viewId === 'view-home'

	_currentView = viewId

	ON_ENTER[viewId]?.()
}

/**
 * Navega para a view de acompanhamento passando um contexto.
 * @param {object} ctx — { tipo, descricao, unidade, referencias, fonte }
 */
export async function navigateToAcompanhamento(ctx) {
	document.querySelectorAll('main > section').forEach((s) => {
		s.hidden = s.id !== 'view-acompanhamento'
	})
	document.getElementById('btn-back').hidden = false
	_currentView = 'view-acompanhamento'
	await onEnterAcompanhamento(ctx)
}
