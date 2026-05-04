// =============================================================
//  theme.js — Gerenciamento de tema claro/escuro
// =============================================================

const STORAGE_KEY = 'appTheme'

/**
 * Lê a preferência salva (ou detecta a do sistema) e aplica o tema.
 * Deve ser chamado o mais cedo possível para evitar flash de tema errado.
 */
export function initTheme() {
	const saved = localStorage.getItem(STORAGE_KEY)
	const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches

	const theme = saved ? saved : prefersDark ? 'dark' : 'light'
	applyTheme(theme)
}

/** Alterna entre claro e escuro. */
export function toggleTheme() {
	const isDark = document.body.classList.contains('dark-mode')
	applyTheme(isDark ? 'light' : 'dark')
}

/**
 * Aplica o tema ao <body> e atualiza o ícone do botão e os ícones dos cards.
 * @param {'light'|'dark'} theme
 */
function applyTheme(theme) {
	const btn = document.getElementById('theme-toggle-btn')

	if (theme === 'dark') {
		document.body.classList.add('dark-mode')
		if (btn) btn.textContent = '☀️'
	} else {
		document.body.classList.remove('dark-mode')
		if (btn) btn.textContent = '🌙'
	}

	// Troca os ícones dos nav-cards conforme o tema
	document.querySelectorAll('.nav-card[data-icon]').forEach((card) => {
		const icon = card.dataset.icon
		const img = card.querySelector('.nav-card-icon')
		if (img) img.src = `assets/${theme}/${icon}.png`
	})

	localStorage.setItem(STORAGE_KEY, theme)

	// Notifica módulos que precisam redesenhar com o novo tema
	window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }))
}
