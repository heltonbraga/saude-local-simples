// =============================================================
//  acompanhamento.js — Gráfico de acompanhamento (data × valor)
//
//  Recebe um contexto { tipo, descricao, unidade, referencias }
//  e desenha um gráfico de linha com pontos coloridos por zona.
//  Renderizado em <canvas> sem dependências externas.
// =============================================================

import { getAllMedicoes, getAllRegistros, getAllTiposMedicao } from './db.js'

// -------------------------------------------------------------
//  Estado
// -------------------------------------------------------------

let _initialized = false
let _ctx         = null   // contexto atual: { tipo, descricao, unidade, referencias, fonte }
                          // fonte: 'medicao' | 'remedio'

// -------------------------------------------------------------
//  API pública — chamada pelo calendário
// -------------------------------------------------------------

/**
 * @param {object} ctx
 * @param {string} ctx.tipo        — id do tipo (String(id) para medições, nome para remédios)
 * @param {string} ctx.descricao   — nome exibido no título
 * @param {string} ctx.unidade     — unidade do eixo Y (pode ser vazio para remédios)
 * @param {Array}  ctx.referencias — zonas [{cor, min, max}]
 * @param {string} ctx.fonte       — 'medicao' | 'remedio'
 */
export async function onEnterAcompanhamento(ctx) {
	_ctx = ctx
	const section = document.getElementById('view-acompanhamento')

	if (!_initialized) {
		section.innerHTML = _shellTemplate()
		_bindListeners()
		_initialized = true
	}

	document.getElementById('acomp-titulo').textContent = ctx.descricao

	await _renderGrafico()
}

// -------------------------------------------------------------
//  Shell
// -------------------------------------------------------------

function _shellTemplate() {
	return /* html */ `
    <div class="acomp-header">
      <h2 id="acomp-titulo" class="acomp-titulo"></h2>
    </div>
    <div class="acomp-canvas-wrap">
      <canvas id="acomp-canvas" class="acomp-canvas"></canvas>
    </div>
    <p id="acomp-vazio" class="empty-msg" hidden>Nenhum registro encontrado.</p>
  `
}

function _bindListeners() {
	// Redesenha ao redimensionar a janela
	window.addEventListener('resize', () => {
		if (!document.getElementById('view-acompanhamento')?.hidden) {
			_renderGrafico()
		}
	})

	// Redesenha ao trocar o tema
	window.addEventListener('themechange', () => {
		if (!document.getElementById('view-acompanhamento')?.hidden) {
			_renderGrafico()
		}
	})
}

// -------------------------------------------------------------
//  Carregar dados
// -------------------------------------------------------------

async function _carregarPontos() {
	if (_ctx.fonte === 'remedio') {
		const registros = await getAllRegistros()
		return registros
			.filter(r => r.nome === _ctx.tipo)
			.map(r => ({
				iso:    r.tomaEm,
				valor:  1,          // remédios não têm valor numérico — conta ocorrências
				label:  r.dosagem || '',
				zonaCor: null,
			}))
			.sort((a, b) => a.iso.localeCompare(b.iso))
	}

	// fonte === 'medicao'
	const [medicoes, tiposMedicao] = await Promise.all([
		getAllMedicoes(),
		getAllTiposMedicao(),
	])

	// Reconstrói referencias caso não venham no ctx (ex: tipos hardcoded promovidos)
	let refs = _ctx.referencias || []
	if (refs.length === 0) {
		const tipoDb = tiposMedicao.find(t => String(t.id) === String(_ctx.tipo))
		if (tipoDb) refs = tipoDb.referencias || []
	}

	return medicoes
		.filter(m => String(m.tipo) === String(_ctx.tipo))
		.map(m => {
			const num    = parseFloat(String(m.valor).replace(',', '.'))
			const zonaCor = _detectarZona(num, refs)
			return {
				iso:    m.registradoEm,
				valor:  isNaN(num) ? null : num,
				label:  `${m.valor} ${m.unidade}`,
				zonaCor,
			}
		})
		.filter(p => p.valor !== null)
		.sort((a, b) => a.iso.localeCompare(b.iso))
}

// -------------------------------------------------------------
//  Renderização do gráfico
// -------------------------------------------------------------

async function _renderGrafico() {
	const pontos  = await _carregarPontos()
	const vazio   = document.getElementById('acomp-vazio')
	const canvas  = document.getElementById('acomp-canvas')

	if (pontos.length === 0) {
		vazio.hidden  = false
		canvas.hidden = true
		return
	}

	vazio.hidden  = true
	canvas.hidden = false

	// Ajusta resolução para telas HiDPI
	const wrap   = canvas.parentElement
	const W      = wrap.clientWidth  || 320
	const H      = Math.max(220, Math.round(W * 0.55))
	const dpr    = window.devicePixelRatio || 1

	canvas.width  = W * dpr
	canvas.height = H * dpr
	canvas.style.width  = W + 'px'
	canvas.style.height = H + 'px'

	const ctx = canvas.getContext('2d')
	ctx.scale(dpr, dpr)

	// Margens
	const PAD = { top: 20, right: 20, bottom: 48, left: 52 }
	const gW  = W - PAD.left - PAD.right
	const gH  = H - PAD.top  - PAD.bottom

	// Escala de valores
	const valores = pontos.map(p => p.valor)
	let minV = Math.min(...valores)
	let maxV = Math.max(...valores)

	// Inclui limites das zonas no range para que as bandas sejam visíveis
	const refs = _ctx.referencias || []
	refs.forEach(z => {
		minV = Math.min(minV, parseFloat(z.min))
		maxV = Math.max(maxV, parseFloat(z.max))
	})

	// Garante range mínimo para não colapsar
	if (minV === maxV) { minV -= 1; maxV += 1 }
	const rangeV = maxV - minV

	// Escala de datas
	const datas  = pontos.map(p => new Date(p.iso).getTime())
	const minD   = Math.min(...datas)
	const maxD   = Math.max(...datas)
	const rangeD = maxD - minD || 1

	const xOf = (iso) => PAD.left + ((new Date(iso).getTime() - minD) / rangeD) * gW
	const yOf = (val) => PAD.top  + (1 - (val - minV) / rangeV) * gH

	// ── Fundo ──
	const isDark = document.body.classList.contains('dark-mode')
	ctx.fillStyle = isDark ? '#1a3c5c' : '#ffffff'
	ctx.fillRect(0, 0, W, H)

	// ── Bandas de zona ──
	const ZONA_ALPHA = { green: 0.12, yellow: 0.15, red: 0.13 }
	const ZONA_COLOR = { green: '#388e3c', yellow: '#f9a825', red: '#c62828' }

	refs.forEach(z => {
		const yTop = yOf(parseFloat(z.max))
		const yBot = yOf(parseFloat(z.min))
		ctx.fillStyle = ZONA_COLOR[z.cor] + Math.round((ZONA_ALPHA[z.cor] || 0.12) * 255).toString(16).padStart(2, '0')
		ctx.fillRect(PAD.left, yTop, gW, yBot - yTop)
	})

	// ── Grid horizontal (5 linhas) ──
	const textColor = isDark ? '#e0e0e0' : '#333333'
	ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'
	ctx.lineWidth   = 1
	ctx.fillStyle   = textColor
	ctx.font        = `${11 * dpr / dpr}px Arial`
	ctx.textAlign   = 'right'
	ctx.textBaseline = 'middle'

	for (let i = 0; i <= 4; i++) {
		const val = minV + (rangeV * i) / 4
		const y   = yOf(val)
		ctx.beginPath()
		ctx.moveTo(PAD.left, y)
		ctx.lineTo(PAD.left + gW, y)
		ctx.stroke()
		ctx.fillText(val.toFixed(1), PAD.left - 6, y)
	}

	// ── Eixo X: datas ──
	ctx.textAlign    = 'center'
	ctx.textBaseline = 'top'
	ctx.fillStyle    = textColor

	// Mostra no máximo 6 labels de data, espaçados uniformemente
	const maxLabels = Math.min(6, pontos.length)
	const step      = Math.max(1, Math.floor(pontos.length / maxLabels))

	pontos.forEach((p, i) => {
		if (i % step !== 0 && i !== pontos.length - 1) return
		const x   = xOf(p.iso)
		const d   = new Date(p.iso)
		const lbl = `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}`
		ctx.save()
		ctx.translate(x, PAD.top + gH + 8)
		ctx.rotate(-Math.PI / 4)
		ctx.fillText(lbl, 0, 0)
		ctx.restore()
	})

	// ── Linha de conexão ──
	ctx.beginPath()
	ctx.strokeStyle = isDark ? '#a95c76' : '#263a9e'
	ctx.lineWidth   = 2
	pontos.forEach((p, i) => {
		const x = xOf(p.iso)
		const y = yOf(p.valor)
		i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
	})
	ctx.stroke()

	// ── Pontos ──
	const DOT_COLOR = { green: '#388e3c', yellow: '#f9a825', red: '#c62828' }
	const DEFAULT_DOT = isDark ? '#a95c76' : '#263a9e'

	pontos.forEach((p) => {
		const x   = xOf(p.iso)
		const y   = yOf(p.valor)
		const col = p.zonaCor ? DOT_COLOR[p.zonaCor] : DEFAULT_DOT

		// Halo
		ctx.beginPath()
		ctx.arc(x, y, 6, 0, Math.PI * 2)
		ctx.fillStyle = col + '33'
		ctx.fill()

		// Ponto sólido
		ctx.beginPath()
		ctx.arc(x, y, 4, 0, Math.PI * 2)
		ctx.fillStyle = col
		ctx.fill()

		// Borda branca/escura
		ctx.beginPath()
		ctx.arc(x, y, 4, 0, Math.PI * 2)
		ctx.strokeStyle = isDark ? '#1a3c5c' : '#ffffff'
		ctx.lineWidth   = 1.5
		ctx.stroke()
	})
}

// -------------------------------------------------------------
//  Utilitários
// -------------------------------------------------------------

function _detectarZona(num, referencias) {
	if (!referencias || referencias.length === 0 || isNaN(num)) return null
	for (const zona of referencias) {
		const min = parseFloat(zona.min)
		const max = parseFloat(zona.max)
		if (!isNaN(min) && !isNaN(max) && num >= min && num <= max) return zona.cor
	}
	return null
}
