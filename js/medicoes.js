// =============================================================
//  medicoes.js — View "Medições"
//
//  Tipos de medição = hardcoded (TIPOS_BASE) + criados pelo usuário (DB).
//  Cada item na lista: nome, input de valor, unidade, botão "+".
//  Ao registrar, verifica zonas de referência e faz flash de cor.
//  Botão "Novo" abre modal para criar novo tipo com zonas opcionais.
// =============================================================

import { addMedicao, getAllTiposMedicao, addTipoMedicao, updateTipoMedicao } from './db.js'
import { escapeHtml } from './utils.js'

// -------------------------------------------------------------
//  Tipos base (hardcoded, sempre presentes)
// -------------------------------------------------------------

const TIPOS_BASE = [
	{ id: 'peso',                   label: 'Peso',                      unidade: 'kg',    inputmode: 'decimal', referencias: [] },
	{ id: 'altura',                 label: 'Altura',                    unidade: 'cm',    inputmode: 'decimal', referencias: [] },
	{ id: 'pressao',                label: 'Pressão arterial',          unidade: 'mmHg',  inputmode: 'text',    referencias: [] },
	//{ id: 'pico_fluxo_expiratorio', label: 'Pico de fluxo expiratório', unidade: 'L/min', inputmode: 'numeric', referencias: [] },
]

// Cores disponíveis para zonas
const CORES_ZONA = [
	{ value: 'green',  label: 'Verde  🟢' },
	{ value: 'yellow', label: 'Amarelo 🟡' },
	{ value: 'red',    label: 'Vermelho 🔴' },
]

// -------------------------------------------------------------
//  Estado local
// -------------------------------------------------------------

let _initialized = false
let _tipos = []        // TIPOS_BASE + tipos do DB
let _tipoEmEdicao = null  // tipo sendo editado no modal

// -------------------------------------------------------------
//  Bootstrap
// -------------------------------------------------------------

export async function onEnterMedicoes() {
	const section = document.getElementById('view-medicoes')

	// Carrega tipos do DB e mescla com os base
	const doDb = await getAllTiposMedicao()
	_tipos = [...TIPOS_BASE, ...doDb]

	if (!_initialized) {
		section.innerHTML = _shellTemplate()
		_bindModalListeners()
		_initialized = true
	}

	_renderLista()
}

// -------------------------------------------------------------
//  Shell (estrutura fixa da view — lista é re-renderizada)
// -------------------------------------------------------------

function _shellTemplate() {
	return /* html */ `
    <div class="view-header">
      <h2>Medições</h2>
      <button id="btn-nova-medicao" class="btn-primary btn-inline">+ Novo</button>
    </div>
    <ul id="lista-medicoes" class="item-list medicao-list" aria-label="Lista de medições"></ul>

    <!-- Modal: Novo tipo de medição -->    <div id="modal-tipo-medicao" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-tipo-title">
      <div class="modal-box">
        <h3 id="modal-tipo-title">Novo Tipo de Medição</h3>
        <form id="form-tipo-medicao" novalidate>

          <label for="tipo-nome">Nome <span aria-hidden="true">*</span></label>
          <input type="text" id="tipo-nome" required placeholder="Ex: Glicemia" />

          <label for="tipo-unidade">Unidade <span aria-hidden="true">*</span></label>
          <input type="text" id="tipo-unidade" required placeholder="Ex: mg/dL" />

          <!-- Zonas de referência -->
          <div class="zonas-header">
            <span class="zonas-title">Referências (opcional)</span>
            <button type="button" id="btn-add-zona" class="btn-secondary-sm">+ Zona</button>
          </div>
          <p class="field-hint" style="margin:4px 0 8px">
            Defina até 3 zonas por intervalo de valores. O app vai piscar a cor ao registrar.
          </p>
          <ul id="lista-zonas" class="zonas-list"></ul>

          <div class="modal-actions">
            <button type="button" id="btn-cancelar-tipo" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">Salvar</button>
          </div>
        </form>
      </div>
    </div>
  `
}

// -------------------------------------------------------------
//  Renderização da lista (chamada sempre que _tipos muda)
// -------------------------------------------------------------

function _renderLista() {
	const lista = document.getElementById('lista-medicoes')
	lista.innerHTML = ''

	_tipos.forEach((tipo) => {
		const li = document.createElement('li')
		li.className = 'medicao-item'
		li.dataset.id = tipo.id ?? tipo.id

		li.innerHTML = `
      <div class="medicao-info">
        <button class="btn-editar-tipo btn-secondary-sm" aria-label="Editar ${escapeHtml(tipo.label)}">✎</button>
        <span class="medicao-label">${escapeHtml(tipo.label)}</span>
      </div>
      <div class="medicao-entrada">
        <input
          type="text"
          inputmode="${tipo.inputmode ?? 'decimal'}"
          class="medicao-input"
          placeholder="${escapeHtml(tipo.unidade)}"
          aria-label="Valor de ${escapeHtml(tipo.label)}"
        />
        <span class="medicao-unidade">${escapeHtml(tipo.unidade)}</span>
        <button class="btn-registrar-medicao" aria-label="Registrar ${escapeHtml(tipo.label)}">+</button>
      </div>
    `

		const input   = li.querySelector('.medicao-input')
		const btn     = li.querySelector('.btn-registrar-medicao')
		const btnEdit = li.querySelector('.btn-editar-tipo')

		input.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') { e.preventDefault(); _registrar(tipo, input, btn) }
		})
		btn.addEventListener('click', () => _registrar(tipo, input, btn))
		btnEdit.addEventListener('click', () => _abrirModal(tipo))

		lista.appendChild(li)
	})
}

// -------------------------------------------------------------
//  Registrar medição + verificar zona
// -------------------------------------------------------------

async function _registrar(tipo, input, btn) {
	const valor = input.value.trim()

	if (!valor) {
		input.focus()
		input.classList.add('input-error')
		setTimeout(() => input.classList.remove('input-error'), 1200)
		return
	}

	await addMedicao({
		tipo:         String(tipo.id),
		label:        tipo.label,
		valor,
		unidade:      tipo.unidade,
		registradoEm: new Date().toISOString(),
	})

	// Feedback no botão
	const original = btn.textContent
	btn.textContent = '✓'
	btn.disabled = true
	input.value = ''
	setTimeout(() => { btn.textContent = original; btn.disabled = false }, 1200)

	// Verificar zona de referência
	const zona = _detectarZona(tipo, valor)
	if (zona) _flashZona(zona.cor)
}

// -------------------------------------------------------------
//  Lógica de zonas
// -------------------------------------------------------------

/**
 * Dado um tipo e um valor string, retorna a zona correspondente ou null.
 * Suporta valores numéricos simples. Pressão "120/80" usa o primeiro número.
 */
function _detectarZona(tipo, valorStr) {
	console.log('[detectarZona]', tipo.label, '| refs:', JSON.stringify(tipo.referencias), '| valor:', valorStr)
	if (!tipo.referencias || tipo.referencias.length === 0) return null

	const num = parseFloat(String(valorStr).replace(',', '.'))
	if (isNaN(num)) return null

	for (const zona of tipo.referencias) {
		const min = parseFloat(zona.min)
		const max = parseFloat(zona.max)
		if (!isNaN(min) && !isNaN(max) && num >= min && num <= max) return zona
	}
	return null
}

/**
 * Faz o overlay piscar com a cor da zona por 1.5s.
 * @param {'green'|'yellow'|'red'} cor
 */
function _flashZona(cor) {
	const overlay = document.getElementById('zona-flash')
	if (!overlay) return

	overlay.className = 'zona-flash'
	void overlay.offsetWidth
	overlay.className = `zona-flash zona-flash--${cor} zona-flash--visible`

	overlay.addEventListener('animationend', () => {
		overlay.className = 'zona-flash'
	}, { once: true })
}

// -------------------------------------------------------------
//  Modal: Novo tipo de medição
// -------------------------------------------------------------

let _zonaCount = 0

function _bindModalListeners() {
	document.getElementById('btn-nova-medicao').addEventListener('click', () => _abrirModal(null))
	document.getElementById('btn-cancelar-tipo').addEventListener('click', _fecharModal)
	document.getElementById('btn-add-zona').addEventListener('click', _adicionarLinhaZona)
	document.getElementById('modal-tipo-medicao').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModal()
	})
	document.getElementById('form-tipo-medicao').addEventListener('submit', async (e) => {
		e.preventDefault()
		await _salvarTipo()
	})
}

function _abrirModal(tipo = null) {
	_tipoEmEdicao = tipo
	_zonaCount = 0
	document.getElementById('lista-zonas').innerHTML = ''
	document.getElementById('form-tipo-medicao').reset()
	document.getElementById('modal-tipo-title').textContent = tipo ? 'Editar Medição' : 'Novo Tipo de Medição'
	document.getElementById('btn-add-zona').disabled = false

	if (tipo) {
		document.getElementById('tipo-nome').value    = tipo.label
		document.getElementById('tipo-unidade').value = tipo.unidade

		// Pré-popula zonas existentes
		;(tipo.referencias || []).forEach((zona) => {
			_adicionarLinhaZona(zona)
		})
	}

	document.getElementById('modal-tipo-medicao').hidden = false
	document.getElementById('tipo-nome').focus()
}

function _fecharModal() {
	document.getElementById('modal-tipo-medicao').hidden = true
}

function _adicionarLinhaZona(prefill = null) {
	if (_zonaCount >= 3) return

	const lista = document.getElementById('lista-zonas')
	const idx   = _zonaCount++

	const li = document.createElement('li')
	li.className = 'zona-row'
	li.dataset.idx = idx
	li.innerHTML = `
    <select class="zona-cor" aria-label="Cor da zona ${idx + 1}">
      ${CORES_ZONA.map(c => `<option value="${c.value}">${c.label}</option>`).join('')}
    </select>
    <input type="number" class="zona-min" placeholder="Mín" step="any" aria-label="Valor mínimo" />
    <span class="zona-sep">–</span>
    <input type="number" class="zona-max" placeholder="Máx" step="any" aria-label="Valor máximo" />
    <button type="button" class="btn-remover-zona" aria-label="Remover zona">✕</button>
  `

	if (prefill) {
		li.querySelector('.zona-cor').value = prefill.cor
		li.querySelector('.zona-min').value = prefill.min
		li.querySelector('.zona-max').value = prefill.max
	}

	li.querySelector('.btn-remover-zona').addEventListener('click', () => {
		li.remove()
		_zonaCount--
		document.getElementById('btn-add-zona').disabled = _zonaCount >= 3
	})

	lista.appendChild(li)
	document.getElementById('btn-add-zona').disabled = _zonaCount >= 3
}

async function _salvarTipo() {
	const nome    = document.getElementById('tipo-nome').value.trim()
	const unidade = document.getElementById('tipo-unidade').value.trim()

	if (!nome || !unidade) {
		alert('Nome e unidade são obrigatórios.')
		return
	}

	const referencias = []
	document.querySelectorAll('#lista-zonas .zona-row').forEach((row) => {
		const cor = row.querySelector('.zona-cor').value
		const min = row.querySelector('.zona-min').value.trim()
		const max = row.querySelector('.zona-max').value.trim()
		if (min !== '' && max !== '') referencias.push({ cor, min, max })
	})

	if (_tipoEmEdicao) {
		// ── Edição ──
		const isDbRecord = typeof _tipoEmEdicao.id === 'number'
		const oldId = _tipoEmEdicao.id

		const atualizado = {
			..._tipoEmEdicao,
			label:        nome,
			unidade,
			referencias,
			atualizadoEm: new Date().toISOString(),
		}

		if (isDbRecord) {
			await updateTipoMedicao(atualizado)
		} else {
			// Hardcoded: promove para DB — não mutamos atualizado.id antes de salvar
			const { id: _removedId, ...semId } = atualizado
			semId.criadoEm = new Date().toISOString()
			const novoId = await addTipoMedicao(semId)
			atualizado.id = novoId
		}

		// Atualiza in-place usando o id original (antes da promoção)
		const idx = _tipos.findIndex((t) => t.id === oldId)
		if (idx !== -1) _tipos[idx] = atualizado

	} else {
		// ── Criação ──
		const novoTipo = {
			label:      nome,
			unidade,
			inputmode:  'decimal',
			referencias,
			criadoEm:   new Date().toISOString(),
		}
		const id = await addTipoMedicao(novoTipo)
		novoTipo.id = id
		_tipos.push(novoTipo)
	}

	_renderLista()
	_fecharModal()
}
