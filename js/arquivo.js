// =============================================================
//  arquivo.js — View "Arquivo": Export e Import de dados
//
//  Formato do backup: ZIP contendo
//    data.json   — todos os stores exceto blobs de exames
//    exames/     — arquivos binários dos exames (um por id)
//
//  Salvar/Abrir arquivo:
//    - Navegadores com suporte à File System Access API
//      (Chrome 86+, Edge 86+): abre o diálogo nativo do SO,
//      permitindo navegar para qualquer pasta — inclusive o
//      Google Drive, OneDrive ou qualquer pasta sincronizada.
//    - Fallback (Firefox, Safari, mobile): comportamento
//      clássico de download / <input type="file">.
// =============================================================

import { zipSync, unzipSync, strToU8, strFromU8 } from './vendor/fflate.mjs'
import {
	getAllStoreNames,
	clearStore,
	restoreItem,
	STORE_EXAMES,
} from './db.js'

import { getAllRemedios }     from './db.js'
import { getAllRegistros }    from './db.js'
import { getAllMedicoes }     from './db.js'
import { getAllTiposMedicao } from './db.js'
import { getAllMedicos }      from './db.js'
import { getAllConsultas }    from './db.js'
import { getAllExames }       from './db.js'

// -------------------------------------------------------------
//  Detecção de suporte
// -------------------------------------------------------------

const FSA_SUPPORTED = typeof window.showSaveFilePicker === 'function'

// -------------------------------------------------------------
//  Estado
// -------------------------------------------------------------

let _initialized = false

const READERS = {
	remedios:       getAllRemedios,
	registros:      getAllRegistros,
	medicoes:       getAllMedicoes,
	tipos_medicao:  getAllTiposMedicao,
	medicos:        getAllMedicos,
	consultas:      getAllConsultas,
	exames:         getAllExames,
}

// -------------------------------------------------------------
//  Bootstrap
// -------------------------------------------------------------

export function onEnterArquivo() {
	const section = document.getElementById('view-arquivo')
	if (!_initialized) {
		section.innerHTML = _shellTemplate()
		_bindListeners()
		_initialized = true
	}
}

// -------------------------------------------------------------
//  Shell
// -------------------------------------------------------------

function _shellTemplate() {
	const exportLabel  = FSA_SUPPORTED ? 'Salvar backup…'   : 'Exportar backup'
	const importLabel  = FSA_SUPPORTED ? 'Abrir backup…'    : 'Selecionar backup'
	const exportDesc   = FSA_SUPPORTED
		? 'Abre o diálogo de salvar arquivo do sistema. Navegue até qualquer pasta — inclusive o <strong>Google Drive</strong>, OneDrive ou outro serviço sincronizado localmente.'
		: 'Gera um arquivo <strong>.zip</strong> com todos os seus dados e dispara o download.'
	const importDesc   = FSA_SUPPORTED
		? 'Abre o diálogo de abrir arquivo do sistema. Selecione um backup <strong>.zip</strong> gerado por esta aplicação. <strong>Atenção: todos os dados atuais serão substituídos.</strong>'
		: 'Selecione um arquivo <strong>.zip</strong> gerado por esta aplicação. <strong>Atenção: todos os dados atuais serão substituídos.</strong>'

	// O file input de fallback só é necessário quando FSA não está disponível
	const fallbackInput = FSA_SUPPORTED ? '' : `
      <div class="file-input-wrap" id="import-file-wrap">
        <label for="import-arquivo" class="file-input-label" id="import-label">
          📎 Selecionar arquivo .zip
        </label>
        <input type="file" id="import-arquivo" accept=".zip" class="file-input-hidden" />
      </div>`

	return /* html */ `
    <div class="view-header">
      <h2>Arquivo</h2>
    </div>

    ${FSA_SUPPORTED ? `
    <div class="arquivo-fsa-badge card">
      <span class="fsa-icon">✅</span>
      <span>Diálogo nativo disponível — você pode salvar diretamente em pastas sincronizadas com a nuvem.</span>
    </div>` : `
    <div class="arquivo-fsa-badge arquivo-fsa-badge--fallback card">
      <span class="fsa-icon">ℹ️</span>
      <span>Seu navegador não suporta o diálogo nativo de arquivo. Use Chrome ou Edge para salvar diretamente em pastas de nuvem.</span>
    </div>`}

    <div class="arquivo-section card">
      <h3 class="arquivo-section-title">📤 Exportar</h3>
      <p class="arquivo-desc">${exportDesc}</p>
      <button id="btn-exportar" class="btn-primary btn-inline">${exportLabel}</button>
      <p id="export-status" class="arquivo-status" hidden></p>
    </div>

    <div class="arquivo-section card">
      <h3 class="arquivo-section-title">📥 Importar</h3>
      <p class="arquivo-desc">${importDesc}</p>
      ${fallbackInput}
      <button id="btn-importar" class="btn-primary btn-inline" ${FSA_SUPPORTED ? '' : 'style="margin-top:10px"'}>
        ${importLabel}
      </button>
      <p id="import-status" class="arquivo-status" hidden></p>
    </div>
  `
}

// -------------------------------------------------------------
//  Listeners
// -------------------------------------------------------------

function _bindListeners() {
	// Fallback file input (only rendered when FSA not supported)
	const fileInput = document.getElementById('import-arquivo')
	if (fileInput) {
		fileInput.addEventListener('change', (e) => {
			const file = e.target.files[0]
			document.getElementById('import-label').textContent =
				file ? `📎 ${file.name}` : '📎 Selecionar arquivo .zip'
		})
	}

	document.getElementById('btn-exportar').addEventListener('click', _exportar)
	document.getElementById('btn-importar').addEventListener('click', _importar)
}

// -------------------------------------------------------------
//  Construir o ZIP (compartilhado entre export e import)
// -------------------------------------------------------------

async function _buildZip(statusEl) {
	// 1. Lê todos os stores
	const storesData = {}
	for (const [name, reader] of Object.entries(READERS)) {
		storesData[name] = await reader()
	}

	// 2. Separa exames: extrai blobs, substitui por referência de arquivo
	const examesComBlob = storesData.exames || []
	const examesSemBlob = []
	const arquivosZip   = {}

	for (const exame of examesComBlob) {
		const filename = `exames/${exame.id}.bin`
		const buf = await exame.arquivo.arrayBuffer()
		arquivosZip[filename] = new Uint8Array(buf)
		const { arquivo: _blob, ...meta } = exame
		examesSemBlob.push({ ...meta, arquivo: filename })
	}
	storesData.exames = examesSemBlob

	// 3. Monta data.json
	const dataJson = JSON.stringify({
		versao:      1,
		exportadoEm: new Date().toISOString(),
		stores:      storesData,
	}, null, 2)

	// 4. Comprime
	_setStatus(statusEl, 'info', 'Comprimindo…')
	const zipped = zipSync({
		'data.json': strToU8(dataJson),
		...arquivosZip,
	}, { level: 6 })

	return zipped
}

// -------------------------------------------------------------
//  EXPORT
// -------------------------------------------------------------

async function _exportar() {
	const btn    = document.getElementById('btn-exportar')
	const status = document.getElementById('export-status')

	btn.disabled    = true
	btn.textContent = 'Exportando…'
	_setStatus(status, 'info', 'Coletando dados…')

	try {
		const zipped  = await _buildZip(status)
		const dataStr = new Date().toISOString().slice(0, 10)
		const nome    = `saude-backup-${dataStr}.zip`

		if (FSA_SUPPORTED) {
			// ── File System Access API ──
			let fileHandle
			try {
				fileHandle = await window.showSaveFilePicker({
					suggestedName: nome,
					types: [{
						description: 'Arquivo ZIP',
						accept: { 'application/zip': ['.zip'] },
					}],
				})
			} catch (e) {
				// Usuário cancelou o diálogo — não é um erro
				if (e.name === 'AbortError') {
					_setStatus(status, 'info', 'Operação cancelada.')
					return
				}
				throw e
			}

			const writable = await fileHandle.createWritable()
			await writable.write(new Blob([zipped], { type: 'application/zip' }))
			await writable.close()

			_setStatus(status, 'ok', `✅ Backup salvo em: ${fileHandle.name}`)

		} else {
			// ── Fallback: download clássico ──
			const blob = new Blob([zipped], { type: 'application/zip' })
			const url  = URL.createObjectURL(blob)
			const a    = document.createElement('a')
			a.href     = url
			a.download = nome
			a.click()
			URL.revokeObjectURL(url)
			_setStatus(status, 'ok', '✅ Backup exportado com sucesso.')
		}

	} catch (err) {
		console.error('[Arquivo] Erro na exportação:', err)
		_setStatus(status, 'erro', `❌ Erro: ${err.message}`)
	} finally {
		btn.disabled    = false
		btn.textContent = FSA_SUPPORTED ? 'Salvar backup…' : 'Exportar backup'
	}
}

// -------------------------------------------------------------
//  IMPORT
// -------------------------------------------------------------

async function _importar() {
	const btn    = document.getElementById('btn-importar')
	const status = document.getElementById('import-status')

	let file = null

	if (FSA_SUPPORTED) {
		// ── File System Access API ──
		let fileHandle
		try {
			;[fileHandle] = await window.showOpenFilePicker({
				types: [{
					description: 'Arquivo ZIP',
					accept: { 'application/zip': ['.zip'] },
				}],
				multiple: false,
			})
		} catch (e) {
			if (e.name === 'AbortError') {
				_setStatus(status, 'info', 'Operação cancelada.')
				return
			}
			throw e
		}
		file = await fileHandle.getFile()

	} else {
		// ── Fallback: <input type="file"> ──
		const fileEl = document.getElementById('import-arquivo')
		file = fileEl?.files[0]
		if (!file) {
			_setStatus(status, 'erro', '❌ Selecione um arquivo .zip primeiro.')
			return
		}
	}

	if (!confirm(
		'Isso vai substituir TODOS os dados atuais pelo conteúdo do backup.\n\nTem certeza?'
	)) return

	btn.disabled    = true
	btn.textContent = 'Importando…'
	_setStatus(status, 'info', 'Lendo arquivo…')

	try {
		const buf      = await file.arrayBuffer()
		const unzipped = unzipSync(new Uint8Array(buf))

		if (!unzipped['data.json']) throw new Error('Arquivo inválido: data.json não encontrado.')
		const dataJson = JSON.parse(strFromU8(unzipped['data.json']))
		if (!dataJson.stores) throw new Error('Formato de backup inválido.')

		_setStatus(status, 'info', 'Limpando dados atuais…')
		for (const storeName of getAllStoreNames()) {
			await clearStore(storeName)
		}

		_setStatus(status, 'info', 'Restaurando dados…')
		for (const [storeName, records] of Object.entries(dataJson.stores)) {
			if (storeName === 'exames') continue
			if (!Array.isArray(records)) continue
			for (const record of records) {
				await restoreItem(storeName, record)
			}
		}

		// Restaura exames com blobs
		for (const meta of (dataJson.stores.exames || [])) {
			const binData = unzipped[meta.arquivo]
			if (!binData) {
				console.warn(`[Arquivo] Arquivo de exame não encontrado: ${meta.arquivo}`)
				continue
			}
			const blob = new Blob([binData], { type: meta.tipoArquivo || 'application/octet-stream' })
			const { arquivo: _ref, ...rest } = meta
			await restoreItem(STORE_EXAMES, { ...rest, arquivo: blob })
		}

		const exportadoEm = new Date(dataJson.exportadoEm).toLocaleString('pt-BR')
		_setStatus(status, 'ok', `✅ Importação concluída. Backup de: ${exportadoEm}`)

		// Limpa o fallback file input se existir
		const fileEl = document.getElementById('import-arquivo')
		if (fileEl) {
			fileEl.value = ''
			document.getElementById('import-label').textContent = '📎 Selecionar arquivo .zip'
		}

	} catch (err) {
		console.error('[Arquivo] Erro na importação:', err)
		_setStatus(status, 'erro', `❌ Erro: ${err.message}`)
	} finally {
		btn.disabled    = false
		btn.textContent = FSA_SUPPORTED ? 'Abrir backup…' : 'Selecionar backup'
	}
}

// -------------------------------------------------------------
//  Utilitários
// -------------------------------------------------------------

function _setStatus(el, tipo, msg) {
	el.textContent = msg
	el.className   = `arquivo-status arquivo-status--${tipo}`
	el.hidden      = false
}
