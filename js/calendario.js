// =============================================================
//  calendario.js — View "Calendário"
//
//  Mostra um calendário mensal. Cada dia com registros exibe
//  um ponto indicador. Clicar no dia abre um painel lateral
//  com todos os eventos daquele dia agrupados por tipo.
//
//  Fontes de dados:
//    registros  — doses de remédios tomadas  (campo: tomaEm)
//    medicoes   — medições registradas       (campo: registradoEm)
// =============================================================

import { getAllRegistros, getAllMedicoes, getAllTiposMedicao, getAllConsultas } from './db.js'
import { navigateToAcompanhamento } from './nav.js'

// -------------------------------------------------------------
//  Estado local
// -------------------------------------------------------------

let _initialized  = false
let _ano          = new Date().getFullYear()
let _mes          = new Date().getMonth()   // 0-based
let _eventos      = {}   // { 'YYYY-MM-DD': [ {tipo, descricao, hora} ] }

const MESES = [
	'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
	'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro',
]
const DIAS_SEMANA = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

// -------------------------------------------------------------
//  Bootstrap
// -------------------------------------------------------------

export async function onEnterCalendario() {
	const section = document.getElementById('view-calendario')

	if (!_initialized) {
		section.innerHTML = _shellTemplate()
		_bindListeners()
		_initialized = true
	}

	await _carregarEventos()
	_renderMes()
}

// -------------------------------------------------------------
//  Shell
// -------------------------------------------------------------

function _shellTemplate() {
	return /* html */ `
    <div class="cal-header">
      <button id="cal-prev" class="cal-nav-btn" aria-label="Mês anterior">&#8249;</button>
      <h2 id="cal-titulo" class="cal-titulo"></h2>
      <button id="cal-next" class="cal-nav-btn" aria-label="Próximo mês">&#8250;</button>
    </div>

    <div class="cal-grid-header">
      ${DIAS_SEMANA.map(d => `<span class="cal-dow">${d}</span>`).join('')}
    </div>
    <div id="cal-grid" class="cal-grid"></div>

    <!-- Painel de detalhes do dia -->
    <div id="cal-painel" class="cal-painel" hidden>
      <div class="cal-painel-header">
        <span id="cal-painel-titulo" class="cal-painel-titulo"></span>
        <button id="cal-painel-fechar" class="cal-painel-fechar" aria-label="Fechar">✕</button>
      </div>
      <ul id="cal-painel-lista" class="cal-painel-lista"></ul>
      <p id="cal-painel-vazio" class="empty-msg" hidden>Nenhum registro neste dia.</p>
    </div>
  `
}

// -------------------------------------------------------------
//  Listeners
// -------------------------------------------------------------

function _bindListeners() {
	document.getElementById('cal-prev').addEventListener('click', () => {
		_mes--
		if (_mes < 0) { _mes = 11; _ano-- }
		_renderMes()
	})

	document.getElementById('cal-next').addEventListener('click', () => {
		_mes++
		if (_mes > 11) { _mes = 0; _ano++ }
		_renderMes()
	})

	document.getElementById('cal-painel-fechar').addEventListener('click', _fecharPainel)
}

// -------------------------------------------------------------
//  Carregar e indexar todos os eventos por data
// -------------------------------------------------------------

async function _carregarEventos() {
	_eventos = {}

	const [registros, medicoes, tiposMedicao, consultas] = await Promise.all([
		getAllRegistros(),
		getAllMedicoes(),
		getAllTiposMedicao(),
		getAllConsultas(),
	])

	// Mapa tipo_id → referencias[] para lookup rápido
	// Inclui também os tipos hardcoded que foram promovidos ao DB
	const refsPorTipo = {}
	tiposMedicao.forEach((t) => {
		if (t.referencias && t.referencias.length > 0) {
			// O id no DB é numérico; o campo tipo salvo na medição é String(id)
			refsPorTipo[String(t.id)] = t.referencias
		}
	})

	registros.forEach((r) => {
		const chave = _isoParaChave(r.tomaEm)
		if (!chave) return
		_adicionarEvento(chave, {
			tipo:      'remedio',
			icone:     '💊',
			descricao: r.nome,
			detalhe:   r.dosagem,
			hora:      _isoParaHora(r.tomaEm),
			// contexto para acompanhamento
			tipoId:      r.nome,
			unidade:     '',
			referencias: [],
			fonte:       'remedio',
		})
	})

	medicoes.forEach((m) => {
		const chave = _isoParaChave(m.registradoEm)
		if (!chave) return

		const refs    = refsPorTipo[String(m.tipo)] || []
		const zonaCor = _detectarZona(m.valor, refs)

		_adicionarEvento(chave, {
			tipo:      'medicao',
			icone:     '📏',
			descricao: m.label || m.tipo,
			detalhe:   `${m.valor} ${m.unidade}`,
			hora:      _isoParaHora(m.registradoEm),
			zonaCor,
			// contexto para acompanhamento
			tipoId:      String(m.tipo),
			unidade:     m.unidade,
			referencias: refs,
			fonte:       'medicao',
		})
	})

	consultas.forEach((c) => {
		const chave = _isoParaChave(c.dataHora)
		if (!chave) return
		_adicionarEvento(chave, {
			tipo:        'consulta',
			icone:       '🩺',
			descricao:   c.nomeMedico,
			detalhe:     c.especialidade || '',
			hora:        _isoParaHora(c.dataHora),
			zonaCor:     null,
			tipoId:      null,
			unidade:     '',
			referencias: [],
			fonte:       'consulta',
		})
	})
}

function _adicionarEvento(chave, evento) {
	if (!_eventos[chave]) _eventos[chave] = []
	_eventos[chave].push(evento)
}

// -------------------------------------------------------------
//  Renderização do mês
// -------------------------------------------------------------

function _renderMes() {
	document.getElementById('cal-titulo').textContent = `${MESES[_mes]} ${_ano}`
	_fecharPainel()

	const grid      = document.getElementById('cal-grid')
	grid.innerHTML  = ''

	const hoje      = new Date()
	const primeiroDia = new Date(_ano, _mes, 1).getDay()   // 0=Dom
	const diasNoMes   = new Date(_ano, _mes + 1, 0).getDate()

	// Células vazias antes do primeiro dia
	for (let i = 0; i < primeiroDia; i++) {
		const vazio = document.createElement('div')
		vazio.className = 'cal-cell cal-cell--vazio'
		grid.appendChild(vazio)
	}

	for (let dia = 1; dia <= diasNoMes; dia++) {
		const chave   = _chave(_ano, _mes, dia)
		const eventos = _eventos[chave] || []
		const isHoje  = hoje.getFullYear() === _ano &&
		                hoje.getMonth()    === _mes &&
		                hoje.getDate()     === dia

		const cell = document.createElement('div')
		cell.className = 'cal-cell' + (isHoje ? ' cal-cell--hoje' : '')
		cell.setAttribute('role', 'button')
		cell.setAttribute('tabindex', '0')
		cell.setAttribute('aria-label', `${dia} de ${MESES[_mes]}`)

		// Número do dia
		const numEl = document.createElement('span')
		numEl.className = 'cal-dia-num'
		numEl.textContent = dia
		cell.appendChild(numEl)

		// Indicadores de eventos (agrupados por tipo, máx 3 pontos)
		if (eventos.length > 0) {
			const dots = document.createElement('div')
			dots.className = 'cal-dots'

			const tipos = [...new Set(eventos.map(e => e.tipo))].slice(0, 3)
			tipos.forEach((tipo) => {
				const dot = document.createElement('span')
				dot.className = `cal-dot cal-dot--${tipo}`
				dots.appendChild(dot)
			})
			cell.appendChild(dots)
		}

		cell.addEventListener('click', () => _abrirPainel(dia, chave, eventos))
		cell.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault()
				_abrirPainel(dia, chave, eventos)
			}
		})

		grid.appendChild(cell)
	}
}

// -------------------------------------------------------------
//  Painel de detalhes do dia
// -------------------------------------------------------------

function _abrirPainel(dia, _chaveIgnorada, eventos) {
	const painel  = document.getElementById('cal-painel')
	const titulo  = document.getElementById('cal-painel-titulo')
	const lista   = document.getElementById('cal-painel-lista')
	const vazio   = document.getElementById('cal-painel-vazio')

	titulo.textContent = `${dia} de ${MESES[_mes]} de ${_ano}`
	lista.innerHTML    = ''

	if (eventos.length === 0) {
		vazio.hidden = false
	} else {
		vazio.hidden = true

		// Ordena por hora
		const ordenados = [...eventos].sort((a, b) => a.hora.localeCompare(b.hora))

		ordenados.forEach((ev) => {
			const li = document.createElement('li')
			li.className = 'cal-evento cal-evento--clicavel'
			li.setAttribute('role', 'button')
			li.setAttribute('tabindex', '0')
			li.setAttribute('aria-label', `Ver acompanhamento de ${ev.descricao}`)

			const detalheHtml = ev.detalhe
				? ev.zonaCor
					? `<span class="cal-evento-detalhe cal-zona-detalhe cal-zona-detalhe--${ev.zonaCor}">${ev.detalhe}</span>`
					: `<span class="cal-evento-detalhe">${ev.detalhe}</span>`
				: ''

			li.innerHTML = `
        <span class="cal-evento-hora">${ev.hora}</span>
        <span class="cal-evento-icone">${ev.icone}</span>
        <span class="cal-evento-texto">
          <strong>${ev.descricao}</strong>
          ${detalheHtml}
        </span>
        <span class="cal-evento-seta">›</span>
      `

			const handler = () => navigateToAcompanhamento({
				tipo:        ev.tipoId,
				descricao:   ev.descricao,
				unidade:     ev.unidade,
				referencias: ev.referencias,
				fonte:       ev.fonte,
			})

			if (ev.fonte !== 'consulta') {
				li.addEventListener('click', handler)
				li.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler() }
				})
			} else {
				li.classList.remove('cal-evento--clicavel')
				li.querySelector('.cal-evento-seta')?.remove()
			}
			lista.appendChild(li)
		})
	}

	painel.hidden = false
}

function _fecharPainel() {
	document.getElementById('cal-painel').hidden = true
}

// -------------------------------------------------------------
//  Utilitários de data
// -------------------------------------------------------------

/** 'YYYY-MM-DD' a partir de uma ISO string, no fuso local */
function _isoParaChave(iso) {
	if (!iso) return null
	const d = new Date(iso)
	if (isNaN(d)) return null
	return _chave(d.getFullYear(), d.getMonth(), d.getDate())
}

function _chave(ano, mes, dia) {
	return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** 'HH:MM' a partir de uma ISO string, no fuso local */
function _isoParaHora(iso) {
	if (!iso) return '--:--'
	const d = new Date(iso)
	if (isNaN(d)) return '--:--'
	return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/**
 * Dado um valor string e um array de referencias, retorna a cor da zona
 * correspondente ou null. Mesma lógica de medicoes.js.
 * @param {string} valorStr
 * @param {Array<{cor, min, max}>} referencias
 * @returns {string|null}
 */
function _detectarZona(valorStr, referencias) {
	if (!referencias || referencias.length === 0) return null
	const num = parseFloat(String(valorStr).replace(',', '.'))
	if (isNaN(num)) return null
	for (const zona of referencias) {
		const min = parseFloat(zona.min)
		const max = parseFloat(zona.max)
		if (!isNaN(min) && !isNaN(max) && num >= min && num <= max) return zona.cor
	}
	return null
}
