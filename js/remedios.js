// =============================================================
//  remedios.js — View "Remédios": template HTML, lógica e DB
// =============================================================

import { getAllRemedios, addRemedio, updateRemedio, addRegistro } from './db.js'
import { escapeHtml } from './utils.js'
import { agendarNotificacoes } from './notificacoes.js'

// -------------------------------------------------------------
//  Template HTML — injetado em <section id="view-remedios">
// -------------------------------------------------------------

export function remediosTemplate() {
	return /* html */ `
    <div class="view-header">
      <h2>Remédios</h2>
      <button id="btn-novo-remedio" class="btn-primary btn-inline">+ Novo</button>
    </div>

    <input
      type="search"
      id="search-remedios"
      class="search-input"
      placeholder="Buscar remédio..."
      aria-label="Buscar remédio"
    />

    <ul id="lista-remedios" class="item-list" aria-live="polite"></ul>
    <p id="remedios-empty" class="empty-msg" hidden>Nenhum remédio cadastrado.</p>

    <!-- Modal: Adicionar / Editar -->
    <div id="modal-remedio" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-remedio-title">
      <div class="modal-box">
        <h3 id="modal-remedio-title">Novo Remédio</h3>
        <form id="form-remedio" novalidate>
          <input type="hidden" id="remedio-id" />

          <label for="remedio-nome">Nome <span aria-hidden="true">*</span></label>
          <input type="text" id="remedio-nome" required placeholder="Ex: Losartana" />

          <label for="remedio-dosagem">Dosagem <span aria-hidden="true">*</span></label>
          <input type="text" id="remedio-dosagem" required placeholder="Ex: 50mg" />

          <label for="remedio-frequencia">Frequência</label>
          <select id="remedio-frequencia">
            <option value="">— selecione —</option>
            <option value="1x ao dia">1x ao dia</option>
            <option value="2x ao dia">2x ao dia</option>
            <option value="3x ao dia">3x ao dia</option>
            <option value="4x ao dia">4x ao dia</option>
          </select>

          <label for="remedio-horario">
            Horário
            <span class="field-hint">(separar múltiplos por vírgula)</span>
          </label>
          <input type="text" id="remedio-horario" placeholder="Ex: 06:00, 18:00" />

          <label for="remedio-indicacoes">Indicações</label>
          <input type="text" id="remedio-indicacoes" placeholder="Ex: Hipertensão, controle de PA" />

          <label for="remedio-observacoes">Observações</label>
          <textarea id="remedio-observacoes" rows="3" placeholder="Instruções, restrições..."></textarea>

          <div class="modal-actions">
            <button type="button" id="btn-cancelar-remedio" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">Salvar</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: Detalhes -->
    <div id="modal-detalhes" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-detalhes-title">
      <div class="modal-box">
        <h3 id="modal-detalhes-title">Detalhes</h3>
        <dl id="detalhes-content" class="detail-list"></dl>
        <div class="modal-actions">
          <button type="button" id="btn-fechar-detalhes" class="btn-secondary">Fechar</button>
          <button type="button" id="btn-editar-remedio" class="btn-primary">Editar</button>
        </div>
      </div>
    </div>
  `
}

// -------------------------------------------------------------
//  Mapa frequência → horários sugeridos
// -------------------------------------------------------------

const HORARIOS_SUGERIDOS = {
	'1x ao dia': '',
	'2x ao dia': '06:00, 18:00',
	'3x ao dia': '06:00, 14:00, 22:00',
	'4x ao dia': '06:00, 12:00, 18:00, 00:00',
}

// -------------------------------------------------------------
//  Estado local
// -------------------------------------------------------------

let _remedioEmFoco = null
let _initialized = false

// -------------------------------------------------------------
//  Bootstrap — chamado pelo nav.js ao entrar na view
// -------------------------------------------------------------

/**
 * Chamado toda vez que o usuário navega para a view de remédios.
 * Injeta o template na primeira visita e sempre re-renderiza a lista.
 */
export function onEnterRemedios() {
	const section = document.getElementById('view-remedios')

	if (!_initialized) {
		section.innerHTML = remediosTemplate()
		_bindListeners()
		_initialized = true
	}

	renderRemedios()
}

// -------------------------------------------------------------
//  Listeners (registrados uma única vez)
// -------------------------------------------------------------

function _bindListeners() {
	document.getElementById('btn-novo-remedio').addEventListener('click', () => abrirModalRemedio(null))

	document.getElementById('search-remedios').addEventListener('input', (e) => {
		renderRemedios(e.target.value.trim())
	})

	// Auto-preenche horário ao mudar frequência, mas só se o usuário não editou manualmente
	document.getElementById('remedio-frequencia').addEventListener('change', (e) => {
		const sugerido = HORARIOS_SUGERIDOS[e.target.value] ?? null
		if (sugerido !== null) {
			document.getElementById('remedio-horario').value = sugerido
		}
	})

	document.getElementById('form-remedio').addEventListener('submit', async (e) => {
		e.preventDefault()
		await _salvarRemedio()
	})

	document.getElementById('btn-cancelar-remedio').addEventListener('click', _fecharModalRemedio)
	document.getElementById('btn-fechar-detalhes').addEventListener('click', _fecharModalDetalhes)

	document.getElementById('btn-editar-remedio').addEventListener('click', () => {
		_fecharModalDetalhes()
		if (_remedioEmFoco) abrirModalRemedio(_remedioEmFoco)
	})

	// Fechar ao clicar fora do modal-box
	document.getElementById('modal-remedio').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModalRemedio()
	})
	document.getElementById('modal-detalhes').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModalDetalhes()
	})
}

// -------------------------------------------------------------
//  Renderização da lista
// -------------------------------------------------------------

export async function renderRemedios(filtro = '') {
	const lista = document.getElementById('lista-remedios')
	const emptyMsg = document.getElementById('remedios-empty')
	if (!lista) return

	lista.innerHTML = ''

	const todos = await getAllRemedios()
	const termo = filtro.toLowerCase()

	const filtrados = termo
		? todos.filter((r) =>
				[r.nome, r.dosagem, r.frequencia, r.horario, r.indicacoes, r.observacoes]
					.filter(Boolean)
					.some((campo) => campo.toLowerCase().includes(termo))
			)
		: todos

	if (filtrados.length === 0) {
		emptyMsg.hidden = false
		return
	}

	emptyMsg.hidden = true

	filtrados.forEach((remedio) => {
		const li = document.createElement('li')
		li.className = 'remedio-item'
		li.innerHTML = `
      <div class="remedio-info">
        <span class="remedio-nome">${escapeHtml(remedio.nome)}</span>
        <span class="remedio-dosagem">${escapeHtml(remedio.dosagem)}</span>
      </div>
      <div class="remedio-acoes">
        <button class="btn-mais btn-secondary-sm"
                aria-label="Ver detalhes de ${escapeHtml(remedio.nome)}">Mais</button>
        <button class="btn-tomou btn-success-sm"
                aria-label="Registrar dose de ${escapeHtml(remedio.nome)}">Tomou</button>
      </div>
    `

		li.querySelector('.btn-mais').addEventListener('click', () => _abrirDetalhes(remedio))
		li.querySelector('.btn-tomou').addEventListener('click', () => _registrarDose(remedio, li))

		lista.appendChild(li)
	})
}

// -------------------------------------------------------------
//  Modal: Adicionar / Editar
// -------------------------------------------------------------

function abrirModalRemedio(remedio) {
	document.getElementById('remedio-id').value = remedio?.id ?? ''
	document.getElementById('remedio-nome').value = remedio?.nome ?? ''
	document.getElementById('remedio-dosagem').value = remedio?.dosagem ?? ''
	document.getElementById('remedio-frequencia').value = remedio?.frequencia ?? ''
	document.getElementById('remedio-horario').value = remedio?.horario ?? ''
	document.getElementById('remedio-indicacoes').value = remedio?.indicacoes ?? ''
	document.getElementById('remedio-observacoes').value = remedio?.observacoes ?? ''
	document.getElementById('modal-remedio-title').textContent = remedio ? 'Editar Remédio' : 'Novo Remédio'

	document.getElementById('modal-remedio').hidden = false
	document.getElementById('remedio-nome').focus()
}

function _fecharModalRemedio() {
	document.getElementById('modal-remedio').hidden = true
	document.getElementById('form-remedio').reset()
}

async function _salvarRemedio() {
	const id = document.getElementById('remedio-id').value
	const remedio = {
		nome: document.getElementById('remedio-nome').value.trim(),
		dosagem: document.getElementById('remedio-dosagem').value.trim(),
		frequencia: document.getElementById('remedio-frequencia').value,
		horario: document.getElementById('remedio-horario').value.trim(),
		indicacoes: document.getElementById('remedio-indicacoes').value.trim(),
		observacoes: document.getElementById('remedio-observacoes').value.trim(),
		atualizadoEm: new Date().toISOString(),
	}

	if (!remedio.nome || !remedio.dosagem) {
		alert('Nome e dosagem são obrigatórios.')
		return
	}

	if (id) {
		await updateRemedio({ ...remedio, id: Number(id) })
	} else {
		remedio.criadoEm = new Date().toISOString()
		await addRemedio(remedio)
	}

	_fecharModalRemedio()
	renderRemedios(document.getElementById('search-remedios').value.trim())

	// Re-agenda lembretes com os dados atualizados
	agendarNotificacoes()
}

// -------------------------------------------------------------
//  Modal: Detalhes (somente leitura)
// -------------------------------------------------------------

function _abrirDetalhes(remedio) {
	_remedioEmFoco = remedio
	document.getElementById('modal-detalhes-title').textContent = remedio.nome

	const campos = [
		['Nome', remedio.nome],
		['Dosagem', remedio.dosagem],
		['Frequência', remedio.frequencia],
		['Horário', remedio.horario],
		['Indicações', remedio.indicacoes],
		['Observações', remedio.observacoes],
		['Cadastrado em', remedio.criadoEm ? new Date(remedio.criadoEm).toLocaleString('pt-BR') : null],
	]

	document.getElementById('detalhes-content').innerHTML = campos
		.filter(([, v]) => v)
		.map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(String(value))}</dd>`)
		.join('')

	document.getElementById('modal-detalhes').hidden = false
}

function _fecharModalDetalhes() {
	document.getElementById('modal-detalhes').hidden = true
	_remedioEmFoco = null
}

// -------------------------------------------------------------
//  Registrar dose ("Tomou")
// -------------------------------------------------------------

async function _registrarDose(remedio, listItem) {
	await addRegistro({
		remedioId: remedio.id,
		nome: remedio.nome,
		dosagem: remedio.dosagem,
		tomaEm: new Date().toISOString(),
	})

	// Feedback visual no botão
	const btn = listItem.querySelector('.btn-tomou')
	if (btn) {
		const original = btn.textContent
		btn.textContent = '✓'
		btn.disabled = true
		setTimeout(() => {
			btn.textContent = original
			btn.disabled = false
		}, 1500)
	}
}
