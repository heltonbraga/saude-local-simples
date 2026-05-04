// =============================================================
//  exames.js — View "Exames"
//
//  Lista de exames salvos. Cada exame tem:
//    - nome (string)
//    - arquivo (Blob — imagem ou PDF)
//    - tipoArquivo (MIME type)
//    - nomeArquivo (nome original do arquivo)
//    - criadoEm (ISO string)
//
//  O arquivo é armazenado como Blob no IndexedDB.
//  Para visualizar, criamos um Object URL temporário.
// =============================================================

import { getAllExames, addExame, deleteExame } from './db.js'
import { escapeHtml } from './utils.js'

// -------------------------------------------------------------
//  Estado local
// -------------------------------------------------------------

let _initialized = false
let _exames      = []
let _objectUrls  = []   // URLs criadas — revogadas ao sair da view

// -------------------------------------------------------------
//  Bootstrap
// -------------------------------------------------------------

export async function onEnterExames() {
	const section = document.getElementById('view-exames')

	_revogarUrls()
	_exames = await getAllExames()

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
      <h2>Exames</h2>
      <button id="btn-novo-exame" class="btn-primary btn-inline">+ Novo</button>
    </div>

    <ul id="lista-exames" class="item-list exame-list" aria-label="Lista de exames"></ul>
    <p id="exames-empty" class="empty-msg" hidden>Nenhum exame cadastrado.</p>

    <!-- Modal: Adicionar exame -->
    <div id="modal-exame" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="modal-exame-title">
      <div class="modal-box">
        <h3 id="modal-exame-title">Novo Exame</h3>
        <form id="form-exame" novalidate>

          <label for="exame-nome">Nome <span aria-hidden="true">*</span></label>
          <input type="text" id="exame-nome" required
                 placeholder="Ex: Hemograma completo" />

          <label for="exame-arquivo">Arquivo <span aria-hidden="true">*</span></label>
          <div class="file-input-wrap">
            <label for="exame-arquivo" class="file-input-label" id="file-label">
              📎 Selecionar arquivo
            </label>
            <input type="file" id="exame-arquivo" required
                   accept="image/*,application/pdf"
                   class="file-input-hidden" />
          </div>
          <p class="field-hint" id="file-hint">Imagens ou PDF. Tamanho máximo recomendado: 10 MB.</p>

          <div class="modal-actions">
            <button type="button" id="btn-cancelar-exame" class="btn-secondary">Cancelar</button>
            <button type="submit" id="btn-salvar-exame" class="btn-primary">Salvar</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Viewer: visualizar arquivo -->
    <div id="modal-viewer" class="modal-overlay" hidden
         role="dialog" aria-modal="true" aria-labelledby="viewer-titulo">
      <div class="modal-box viewer-box">
        <div class="viewer-header">
          <span id="viewer-titulo" class="viewer-titulo"></span>
          <button id="btn-fechar-viewer" class="cal-painel-fechar" aria-label="Fechar">✕</button>
        </div>
        <div id="viewer-content" class="viewer-content"></div>
      </div>
    </div>
  `
}

// -------------------------------------------------------------
//  Renderização da lista
// -------------------------------------------------------------

function _renderLista() {
	const lista = document.getElementById('lista-exames')
	const vazio = document.getElementById('exames-empty')
	lista.innerHTML = ''

	if (_exames.length === 0) {
		vazio.hidden = false
		return
	}
	vazio.hidden = true

	// Mais recentes primeiro
	const ordenados = [..._exames].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))

	ordenados.forEach((exame) => {
		const li = document.createElement('li')
		li.className = 'exame-item'

		const data = new Date(exame.criadoEm).toLocaleDateString('pt-BR')
		const isImg = exame.tipoArquivo?.startsWith('image/')
		const isPdf = exame.tipoArquivo === 'application/pdf'
		const icone = isImg ? '🖼️' : isPdf ? '📄' : '📎'

		li.innerHTML = `
      <div class="exame-info">
        <span class="exame-icone">${icone}</span>
        <div class="exame-texto">
          <span class="exame-nome">${escapeHtml(exame.nome)}</span>
          <span class="exame-meta">${escapeHtml(exame.nomeArquivo)} · ${data}</span>
        </div>
      </div>
      <div class="exame-acoes">
        <button class="btn-ver-exame btn-secondary-sm"
                aria-label="Visualizar ${escapeHtml(exame.nome)}">Ver</button>
        <button class="btn-del-exame btn-danger-sm"
                aria-label="Excluir ${escapeHtml(exame.nome)}">✕</button>
      </div>
    `

		li.querySelector('.btn-ver-exame').addEventListener('click', () => _abrirViewer(exame))
		li.querySelector('.btn-del-exame').addEventListener('click', () => _excluir(exame, li))

		lista.appendChild(li)
	})
}

// -------------------------------------------------------------
//  Listeners
// -------------------------------------------------------------

function _bindListeners() {
	document.getElementById('btn-novo-exame').addEventListener('click', _abrirModal)
	document.getElementById('btn-cancelar-exame').addEventListener('click', _fecharModal)
	document.getElementById('modal-exame').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharModal()
	})

	// Atualiza o label do file input com o nome do arquivo selecionado
	document.getElementById('exame-arquivo').addEventListener('change', (e) => {
		const file = e.target.files[0]
		const label = document.getElementById('file-label')
		label.textContent = file ? `📎 ${file.name}` : '📎 Selecionar arquivo'
	})

	document.getElementById('form-exame').addEventListener('submit', async (e) => {
		e.preventDefault()
		await _salvar()
	})

	document.getElementById('btn-fechar-viewer').addEventListener('click', _fecharViewer)
	document.getElementById('modal-viewer').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) _fecharViewer()
	})
}

// -------------------------------------------------------------
//  Modal: Adicionar exame
// -------------------------------------------------------------

function _abrirModal() {
	document.getElementById('form-exame').reset()
	document.getElementById('file-label').textContent = '📎 Selecionar arquivo'
	document.getElementById('modal-exame').hidden = false
	document.getElementById('exame-nome').focus()
}

function _fecharModal() {
	document.getElementById('modal-exame').hidden = true
}

async function _salvar() {
	const nome    = document.getElementById('exame-nome').value.trim()
	const fileEl  = document.getElementById('exame-arquivo')
	const file    = fileEl.files[0]

	if (!nome)  { alert('Nome é obrigatório.'); return }
	if (!file)  { alert('Selecione um arquivo.'); return }

	const btn = document.getElementById('btn-salvar-exame')
	btn.disabled = true
	btn.textContent = 'Salvando…'

	// Lê o arquivo como Blob (File já é um Blob, mas slice() garante uma cópia limpa)
	const blob = file.slice(0, file.size, file.type)

	await addExame({
		nome,
		arquivo:      blob,
		tipoArquivo:  file.type,
		nomeArquivo:  file.name,
		tamanho:      file.size,
		criadoEm:     new Date().toISOString(),
	})

	_exames = await getAllExames()
	_fecharModal()
	_renderLista()

	btn.disabled = false
	btn.textContent = 'Salvar'
}

// -------------------------------------------------------------
//  Excluir
// -------------------------------------------------------------

async function _excluir(exame, li) {
	if (!confirm(`Excluir "${exame.nome}"?`)) return
	await deleteExame(exame.id)
	_exames = _exames.filter(e => e.id !== exame.id)
	li.remove()
	if (_exames.length === 0) {
		document.getElementById('exames-empty').hidden = false
	}
}

// -------------------------------------------------------------
//  Viewer
// -------------------------------------------------------------

function _abrirViewer(exame) {
	const url = URL.createObjectURL(exame.arquivo)
	_objectUrls.push(url)

	document.getElementById('viewer-titulo').textContent = exame.nome
	const content = document.getElementById('viewer-content')
	content.innerHTML = ''

	if (exame.tipoArquivo?.startsWith('image/')) {
		const img = document.createElement('img')
		img.src = url
		img.alt = exame.nome
		img.className = 'viewer-img'
		content.appendChild(img)
	} else if (exame.tipoArquivo === 'application/pdf') {
		const iframe = document.createElement('iframe')
		iframe.src = url
		iframe.className = 'viewer-pdf'
		iframe.title = exame.nome
		content.appendChild(iframe)
	} else {
		// Arquivo genérico — oferece download
		const a = document.createElement('a')
		a.href = url
		a.download = exame.nomeArquivo
		a.className = 'btn-primary btn-inline'
		a.style.display = 'inline-block'
		a.style.marginTop = '16px'
		a.textContent = `⬇ Baixar ${exame.nomeArquivo}`
		content.appendChild(a)
	}

	document.getElementById('modal-viewer').hidden = false
}

function _fecharViewer() {
	document.getElementById('modal-viewer').hidden = true
	document.getElementById('viewer-content').innerHTML = ''
	_revogarUrls()
}

// -------------------------------------------------------------
//  Utilitários
// -------------------------------------------------------------

function _revogarUrls() {
	_objectUrls.forEach(u => URL.revokeObjectURL(u))
	_objectUrls = []
}
