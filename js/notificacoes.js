// =============================================================
//  notificacoes.js — Lembretes de medicamentos via Notifications API
//
//  Estratégia:
//    - Ao abrir o app, pede permissão (se ainda não concedida)
//    - Lê todos os remédios com campo "horario" preenchido
//    - Para cada um, calcula quantos ms faltam até o horário hoje
//    - Agenda um setTimeout que dispara showNotification() via SW
//    - Cancela e re-agenda sempre que remédios são salvos/editados
//
//  Limitação conhecida:
//    - Os timeouts vivem na aba do browser. Se o app for fechado
//      completamente, os lembretes do dia não disparam.
//      Isso é uma limitação do modelo sem servidor push.
//      No Android com o app instalado (PWA), o SW pode ser
//      acordado via Periodic Background Sync (implementação futura).
// =============================================================

import { getAllRemedios } from './db.js'

// IDs dos timeouts ativos — guardados para poder cancelar antes de re-agendar
const _timers = []

// -------------------------------------------------------------
//  API pública
// -------------------------------------------------------------

/**
 * Pede permissão de notificação ao usuário (apenas se ainda não decidiu).
 * Retorna true se a permissão foi concedida.
 * @returns {Promise<boolean>}
 */
export async function pedirPermissaoNotificacao() {
	if (!('Notification' in window)) {
		console.warn('[Notificações] API não suportada neste browser.')
		return false
	}

	if (Notification.permission === 'granted') return true
	if (Notification.permission === 'denied') return false

	const result = await Notification.requestPermission()
	return result === 'granted'
}

/**
 * Cancela todos os lembretes pendentes e re-agenda com base nos
 * remédios atuais no banco. Deve ser chamado:
 *   - No bootstrap do app
 *   - Após salvar ou editar um remédio
 */
export async function agendarNotificacoes() {
	_cancelarTodos()

	if (!('Notification' in window) || Notification.permission !== 'granted') return

	const remedios = await getAllRemedios()
	const comHorario = remedios.filter((r) => r.horario && r.horario.trim() !== '')

	if (comHorario.length === 0) return

	const agora = new Date()

	comHorario.forEach((remedio) => {
		// Horário pode conter múltiplos valores separados por vírgula: "06:00, 18:00"
		const horarios = remedio.horario.split(',').map((h) => h.trim()).filter(Boolean)

		horarios.forEach((horario) => {
			const msAte = _msAteHorario(horario, agora)

			if (msAte === null || msAte < 0) return

			const timerId = setTimeout(() => {
				_dispararNotificacao(remedio, horario)
			}, msAte)

			_timers.push(timerId)

			console.log(`[Notificações] "${remedio.nome}" às ${horario} em ${Math.round(msAte / 60000)} min`)
		})
	})
}

// -------------------------------------------------------------
//  Internos
// -------------------------------------------------------------

function _cancelarTodos() {
	_timers.forEach((id) => clearTimeout(id))
	_timers.length = 0
}

/**
 * Parseia "HH:MM" e retorna { h, m } ou null se inválido.
 */
function _parseHorario(horario) {
	const match = String(horario).match(/^(\d{1,2}):(\d{2})$/)
	if (!match) return null
	const h = parseInt(match[1], 10)
	const m = parseInt(match[2], 10)
	if (h > 23 || m > 59) return null
	return { h, m }
}

/**
 * Calcula quantos milissegundos faltam até o horário "HH:MM" hoje.
 * Retorna negativo se o horário já passou.
 * Retorna null se o horário for inválido.
 */
function _msAteHorario(horario, agora) {
	const parsed = _parseHorario(horario)
	if (!parsed) return null

	const alvo = new Date(agora)
	alvo.setHours(parsed.h, parsed.m, 0, 0)

	return alvo.getTime() - agora.getTime()
}

/**
 * Dispara a notificação via Service Worker (se registrado) ou
 * diretamente via new Notification() como fallback.
 */
async function _dispararNotificacao(remedio, horario) {
	const titulo = `💊 Hora do remédio`
	const opcoes = {
		body: `${remedio.nome} — ${remedio.dosagem}`,
		icon: 'assets/icon-192x192.png',
		badge: 'assets/icon-192x192.png',
		tag: `remedio-${remedio.id}-${horario}`,  // único por remédio+horário
		renotify: true,
		data: { remedioId: remedio.id },
	}

	if ('serviceWorker' in navigator) {
		const registration = await navigator.serviceWorker.ready
		registration.showNotification(titulo, opcoes)
	} else {
		new Notification(titulo, opcoes)
	}
}
