// =============================================================
//  medicos.js — View "Médicos"
//
//  Lista de médicos cadastrados. Cada item mostra:
//    - nome e especialidade
//    - botão ✎ para editar
//    - botão + para agendar consulta
//
//  Consultas agendadas aparecem no Calendário como eventos
//  do tipo 'consulta'.
// =============================================================

import { getAllMedicos, addMedico, updateMedico, addConsulta } from './db.js'
import { escapeHtml } from './utils.js'

// -------------------------------------------------------------
//  Estado local
// -------------------------------------------------------------

let _initialized    = false
let _medicos        = []
let _medicoEmEdicao = null

// -------------------------------------------------------------
//  Bootstrap
// -------------------------------------------------------------

export async function onEnterMedicos() {
	const section = document.getElementById('view-medicos')

	_medicos = await getAllMedicos()

	if (!_initialized) {
		section.innerHTML = _shellTemplate()
		_bindListeners()
		_initialized = true
	}

	_renderLista()
}

// -------------------------------------------------------------
//  Shell
// -------------------------------------------------------------

function _shellTemplate() {
	return /* html */ `
    <div class="view-header">
      <h2>Médicos</h2>
      <button id="btn-novo-medico" class="btn-primary btn-inline">+ Novo</button>
    </div>
    <ul id="lista-medicos" class="item-list medico-list" aria-label="Lista de médicos"></ul>
    <p id="medicos-empty" class="empty-msg" hidden>Nenhum médico cadastrado.</p>

    <!-- Modal: Criar / Editar médico -->
    <div id="modal-medico" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-medico-title">
      <div class="modal-box">
        <h3 id="modal-medico-title">Novo Médico</h3>
        <form id="form-medico" novalidate>
          <input type="hidden" id="medico-id" />

          <label for="medico-nome">Nome <span aria-hidden="true">*</span></label>
          <input type="text" id="medico-nome" required placeholder="Dr. João Silva" />

          <label for="medico-especialidade">Especialidade</label>
          <input type="text" id="medico-especialidade" placeholder="Ex: Cardiologista" />

          <label for="medico-endereco">Endereço</label>
          <input type="text" id="medico-endereco" placeholder="Ex: Rua das Flores, 123" />

          <label for="medico-contato">Contato</label>
          <input type="text" id="medico-contato" placeholder="Ex: (11) 99999-9999" />

          <div class="modal-actions">
            <button type="button" id="btn-cancelar-medico" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">Salvar</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: Agendar consulta -->
    <div id="modal-consulta" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-consulta-title">
      <div class="modal-box">
        <h3 id="modal-consulta-title">Agendar Consulta</h3>
        <form id="form-consulta" novalidate>
          <input type="hidden" id="consulta-medico-id" />

          <label for="consulta-data">Data e hora <span aria-hidden="true">*</span></label>
          <input type="datetime-local" id="consulta-data" required />

          <div class="modal-actions">
            <button type="button" id="btn-cancelar-consulta" class="btn-secondary">Cancelar</button>
            <button type="submit" class="btn-primary">Confirmar</button>
          </div>
        </form>
      </div>
    </div>
  `
}

// -------------------------------------------------------------
//  Renderização da lista
// -------------------------------------------------------------

function _renderLista() {
	const lista  = document.getElementById('lista-medicos')
	const vazio  = document.getElementById('medicos-empty')
	lista.innerHTML = ''

	if (_medicos.length === 0) {
		vazio.hidden = false
		return
	}
	vazio.hidden = true

	_medicos.forEach((medico) => {
		const li = document.createElement('li')
		li.className = 'medico-item'

		li.innerHTML = `
      <div class="medico-info">
        <button class="btn-editar-medico btn-secondary-sm"
                aria-label="Editar ${escapeHtml(medico.nome)}">✎</button>
        <div class="medico-texto">
          <span class="medico-nome">${escapeHtml(medico.nome)}</span>
          ${medico.especialidade
            ? `<span class="medico-especialidade">${escapeHtml(medico.especialidade)}</span>`
            : ''}
        </div>
      </div>
      <button class="btn-agendar btn-success-sm"
              aria-label="Agendar consulta com ${escapeHtml(medico.nome)}">+</button>
    `

		li.querySelector('.btn-editar-medico').addEventListener('click', () => _abrirModalMedico(medico))
		li.querySelector('.btn-agendar').addEventListener('click', () => _abrirModalConsulta(medico))

		lista.appendChild(li)
	})
}

// -------------------------------------------------------------
//  Modal: Criar / Editar médico
// -------------------------------------------------------------

function _bindListeners() {
	document.getElementById('btn-novo-medico').addEventListener('click', () => _abrirModalMedico(null))
	document.getElementById('btn-cancelar-medico').addEventListener('click', _fecharModalMedico)
	document.getElementById('modal-medico').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModalMedico()
	})
	document.getElementById('form-medico').addEventListener('submit', async (e) => {
		e.preventDefault()
		await _salvarMedico()
	})

	document.getElementById('btn-cancelar-consulta').addEventListener('click', _fecharModalConsulta)
	document.getElementById('modal-consulta').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModalConsulta()
	})
	document.getElementById('form-consulta').addEventListener('submit', async (e) => {
		e.preventDefault()
		await _salvarConsulta()
	})
}

function _abrirModalMedico(medico) {
	_medicoEmEdicao = medico
	document.getElementById('medico-id').value            = medico?.id ?? ''
	document.getElementById('medico-nome').value          = medico?.nome ?? ''
	document.getElementById('medico-especialidade').value = medico?.especialidade ?? ''
	document.getElementById('medico-endereco').value      = medico?.endereco ?? ''
	document.getElementById('medico-contato').value       = medico?.contato ?? ''
	document.getElementById('modal-medico-title').textContent = medico ? 'Editar Médico' : 'Novo Médico'
	document.getElementById('modal-medico').hidden = false
	document.getElementById('medico-nome').focus()
}

function _fecharModalMedico() {
	document.getElementById('modal-medico').hidden = true
	document.getElementById('form-medico').reset()
	_medicoEmEdicao = null
}

async function _salvarMedico() {
	const nome = document.getElementById('medico-nome').value.trim()
	if (!nome) { alert('Nome é obrigatório.'); return }

	const dados = {
		nome,
		especialidade: document.getElementById('medico-especialidade').value.trim(),
		endereco:      document.getElementById('medico-endereco').value.trim(),
		contato:       document.getElementById('medico-contato').value.trim(),
		atualizadoEm:  new Date().toISOString(),
	}

	const id = document.getElementById('medico-id').value

	if (id) {
		const atualizado = { ...dados, id: Number(id) }
		await updateMedico(atualizado)
		const idx = _medicos.findIndex(m => m.id === Number(id))
		if (idx !== -1) _medicos[idx] = atualizado
	} else {
		dados.criadoEm = new Date().toISOString()
		const novoId = await addMedico(dados)
		dados.id = novoId
		_medicos.push(dados)
	}

	_fecharModalMedico()
	_renderLista()
}

// -------------------------------------------------------------
//  Modal: Agendar consulta
// -------------------------------------------------------------

function _abrirModalConsulta(medico) {
	document.getElementById('consulta-medico-id').value = medico.id
	document.getElementById('modal-consulta-title').textContent =
		`Consulta — ${medico.nome}`

	// Pré-preenche com data/hora atual arredondada para próxima hora
	const agora = new Date()
	agora.setMinutes(0, 0, 0)
	agora.setHours(agora.getHours() + 1)
	// datetime-local espera 'YYYY-MM-DDTHH:MM'
	const pad = (n) => String(n).padStart(2, '0')
	const local = `${agora.getFullYear()}-${pad(agora.getMonth()+1)}-${pad(agora.getDate())}T${pad(agora.getHours())}:00`
	document.getElementById('consulta-data').value = local

	document.getElementById('modal-consulta').hidden = false
	document.getElementById('consulta-data').focus()
}

function _fecharModalConsulta() {
	document.getElementById('modal-consulta').hidden = true
	document.getElementById('form-consulta').reset()
}

async function _salvarConsulta() {
	const medicoId = Number(document.getElementById('consulta-medico-id').value)
	const dataHoraLocal = document.getElementById('consulta-data').value
	if (!dataHoraLocal) { alert('Data e hora são obrigatórias.'); return }

	const medico = _medicos.find(m => m.id === medicoId)

	await addConsulta({
		medicoId,
		nomeMedico:      medico?.nome ?? '',
		especialidade:   medico?.especialidade ?? '',
		dataHora:        new Date(dataHoraLocal).toISOString(),
		criadoEm:        new Date().toISOString(),
	})

	_fecharModalConsulta()

	// Feedback
	const btn = document.querySelector(`.btn-agendar[aria-label*="${escapeHtml(medico?.nome ?? '')}"]`)
	if (btn) {
		const orig = btn.textContent
		btn.textContent = '✓'
		btn.disabled = true
		setTimeout(() => { btn.textContent = orig; btn.disabled = false }, 1500)
	}
}
