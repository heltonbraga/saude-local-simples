// =============================================================
//  db.js — IndexedDB: inicialização e operações de dados
//
//  Stores:
//    remedios        — medicamentos cadastrados
//    registros       — histórico de doses tomadas
//    medicoes        — registros de medições (peso, PA, etc.)
//    tipos_medicao   — tipos de medição criados pelo usuário
//    medicos         — médicos cadastrados
//    consultas       — consultas/appointments agendadas
//    exames          — exames com arquivo (Blob) anexado
// =============================================================

const DB_NAME = 'AppDatabase'
const DB_VERSION = 6

export const STORE_REMEDIOS       = 'remedios'
export const STORE_REGISTROS      = 'registros'
export const STORE_MEDICOES       = 'medicoes'
export const STORE_TIPOS_MEDICAO  = 'tipos_medicao'
export const STORE_MEDICOS        = 'medicos'
export const STORE_CONSULTAS      = 'consultas'
export const STORE_EXAMES         = 'exames'

let _db = null

// -------------------------------------------------------------
//  Inicialização
// -------------------------------------------------------------

/**
 * Abre o banco (ou retorna a instância em cache).
 * Deve ser chamado uma vez no bootstrap da aplicação.
 * @returns {Promise<IDBDatabase>}
 */
export function initDatabase() {
	if (_db) return Promise.resolve(_db)

	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION)

		request.onerror = (e) => {
			console.error('Erro ao abrir o banco de dados:', e.target.error)
			reject(e.target.error)
		}

		request.onsuccess = (e) => {
			_db = e.target.result
			console.log('✅ IndexedDB conectado.')
			resolve(_db)
		}

		request.onupgradeneeded = (e) => {
			const db = e.target.result

			if (!db.objectStoreNames.contains(STORE_REMEDIOS)) {
				const store = db.createObjectStore(STORE_REMEDIOS, { keyPath: 'id', autoIncrement: true })
				store.createIndex('nome', 'nome', { unique: false })
				console.log("⚙️ Store 'remedios' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_REGISTROS)) {
				const store = db.createObjectStore(STORE_REGISTROS, { keyPath: 'id', autoIncrement: true })
				store.createIndex('remedioId', 'remedioId', { unique: false })
				store.createIndex('tomaEm', 'tomaEm', { unique: false })
				console.log("⚙️ Store 'registros' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_MEDICOES)) {
				const store = db.createObjectStore(STORE_MEDICOES, { keyPath: 'id', autoIncrement: true })
				store.createIndex('tipo', 'tipo', { unique: false })
				store.createIndex('registradoEm', 'registradoEm', { unique: false })
				console.log("⚙️ Store 'medicoes' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_TIPOS_MEDICAO)) {
				db.createObjectStore(STORE_TIPOS_MEDICAO, { keyPath: 'id', autoIncrement: true })
				console.log("⚙️ Store 'tipos_medicao' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_MEDICOS)) {
				db.createObjectStore(STORE_MEDICOS, { keyPath: 'id', autoIncrement: true })
				console.log("⚙️ Store 'medicos' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_CONSULTAS)) {
				const store = db.createObjectStore(STORE_CONSULTAS, { keyPath: 'id', autoIncrement: true })
				store.createIndex('medicoId', 'medicoId', { unique: false })
				store.createIndex('dataHora', 'dataHora', { unique: false })
				console.log("⚙️ Store 'consultas' criado.")
			}

			if (!db.objectStoreNames.contains(STORE_EXAMES)) {
				const store = db.createObjectStore(STORE_EXAMES, { keyPath: 'id', autoIncrement: true })
				store.createIndex('criadoEm', 'criadoEm', { unique: false })
				console.log("⚙️ Store 'exames' criado.")
			}
		}
	})
}

// -------------------------------------------------------------
//  API — Remédios
// -------------------------------------------------------------

export const getAllRemedios = () => dbGetAll(STORE_REMEDIOS)
export const addRemedio = (remedio) => dbAdd(STORE_REMEDIOS, remedio)
export const updateRemedio = (remedio) => dbPut(STORE_REMEDIOS, remedio)

// -------------------------------------------------------------
//  API — Registros de doses
// -------------------------------------------------------------

export const addRegistro = (registro) => dbAdd(STORE_REGISTROS, registro)

/**
 * Atualiza apenas o campo de data de um registro de dose.
 */
export async function updateRegistroData(id, novaDataIso) {
	const record = await dbGet(STORE_REGISTROS, id)
	if (!record) return
	return dbPut(STORE_REGISTROS, { ...record, tomaEm: novaDataIso })
}

// -------------------------------------------------------------
//  API — Medições
// -------------------------------------------------------------

export const addMedicao          = (m)  => dbAdd(STORE_MEDICOES, m)
export const getMedicoesPorTipo  = (t)  => dbGetByIndex(STORE_MEDICOES, 'tipo', t)

/**
 * Atualiza apenas o campo de data de uma medição.
 */
export async function updateMedicaoData(id, novaDataIso) {
	const record = await dbGet(STORE_MEDICOES, id)
	if (!record) return
	return dbPut(STORE_MEDICOES, { ...record, registradoEm: novaDataIso })
}

// -------------------------------------------------------------
//  API — Calendário (leitura de todos os registros de qualquer store)
// -------------------------------------------------------------

export const getAllRegistros = () => dbGetAll(STORE_REGISTROS)
export const getAllMedicoes  = () => dbGetAll(STORE_MEDICOES)

export const getAllTiposMedicao  = ()   => dbGetAll(STORE_TIPOS_MEDICAO)
export const addTipoMedicao      = (t)  => dbAdd(STORE_TIPOS_MEDICAO, t)
export const updateTipoMedicao   = (t)  => dbPut(STORE_TIPOS_MEDICAO, t)

// -------------------------------------------------------------
//  API — Médicos
// -------------------------------------------------------------

export const getAllMedicos   = ()  => dbGetAll(STORE_MEDICOS)
export const addMedico       = (m) => dbAdd(STORE_MEDICOS, m)
export const updateMedico    = (m) => dbPut(STORE_MEDICOS, m)

// -------------------------------------------------------------
//  API — Consultas
// -------------------------------------------------------------

export const getAllConsultas  = ()  => dbGetAll(STORE_CONSULTAS)
export const addConsulta      = (c) => dbAdd(STORE_CONSULTAS, c)

/**
 * Atualiza apenas o campo de data de uma consulta.
 */
export async function updateConsultaData(id, novaDataIso) {
	const record = await dbGet(STORE_CONSULTAS, id)
	if (!record) return
	return dbPut(STORE_CONSULTAS, { ...record, dataHora: novaDataIso })
}

// -------------------------------------------------------------
//  API — Exames
// -------------------------------------------------------------

export const getAllExames  = ()  => dbGetAll(STORE_EXAMES)
export const addExame      = (e) => dbAdd(STORE_EXAMES, e)
export const deleteExame   = (id) => dbDelete(STORE_EXAMES, id)

// -------------------------------------------------------------
//  Helpers genéricos (internos)
// -------------------------------------------------------------

function dbGetAll(storeName) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readonly')
		const req = tx.objectStore(storeName).getAll()
		req.onsuccess = (e) => resolve(e.target.result)
		req.onerror = (e) => reject(e.target.error)
	})
}

function dbGet(storeName, id) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readonly')
		const req = tx.objectStore(storeName).get(id)
		req.onsuccess = (e) => resolve(e.target.result)
		req.onerror = (e) => reject(e.target.error)
	})
}

function dbGetByIndex(storeName, indexName, value) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readonly')
		const req = tx.objectStore(storeName).index(indexName).getAll(value)
		req.onsuccess = (e) => resolve(e.target.result)
		req.onerror = (e) => reject(e.target.error)
	})
}

function dbAdd(storeName, item) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readwrite')
		const req = tx.objectStore(storeName).add(item)
		req.onsuccess = (e) => resolve(e.target.result)
		req.onerror = (e) => reject(e.target.error)
	})
}

function dbPut(storeName, item) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readwrite')
		const req = tx.objectStore(storeName).put(item)
		req.onsuccess = (e) => resolve(e.target.result)
		req.onerror = (e) => reject(e.target.error)
	})
}

function dbDelete(storeName, id) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readwrite')
		const req = tx.objectStore(storeName).delete(id)
		req.onsuccess = () => resolve()
		req.onerror = (e) => reject(e.target.error)
	})
}

// -------------------------------------------------------------
//  Helpers para Arquivo (export/import)
// -------------------------------------------------------------

/**
 * Apaga todos os registros de um store.
 */
export function clearStore(storeName) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readwrite')
		const req = tx.objectStore(storeName).clear()
		req.onsuccess = () => resolve()
		req.onerror = (e) => reject(e.target.error)
	})
}

/**
 * Insere um item preservando seu id original (usa put, não add).
 * Usado na importação para restaurar ids exatos do backup.
 */
export function restoreItem(storeName, item) {
	return new Promise((resolve, reject) => {
		const tx = _db.transaction([storeName], 'readwrite')
		const req = tx.objectStore(storeName).put(item)
		req.onsuccess = () => resolve()
		req.onerror = (e) => reject(e.target.error)
	})
}

/** Lista todos os nomes de stores disponíveis. */
export function getAllStoreNames() {
	return [
		STORE_REMEDIOS,
		STORE_REGISTROS,
		STORE_MEDICOES,
		STORE_TIPOS_MEDICAO,
		STORE_MEDICOS,
		STORE_CONSULTAS,
		STORE_EXAMES,
	]
}
