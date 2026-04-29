// =============================================================
//  utils.js — Funções utilitárias compartilhadas
// =============================================================

/**
 * Escapa caracteres especiais HTML para evitar XSS
 * ao inserir texto dinâmico no DOM via innerHTML.
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')
}
