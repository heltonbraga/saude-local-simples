// =============================================================
//  db.js — IndexedDB: inicialização e operações de dados
//
//  Stores:
//    remedios        — medicamentos cadastrados
//    registros       — histórico de doses tomadas
//    medicoes        — registros de medições (peso, PA, etc.)
//    tipos_medicao   — tipos de medição criados pelo usuário
// =============================================================

const DB_NAME = 'AppDatabase'
const DB_VERSION = 4

export const STORE_REMEDIOS       = 'remedios'
export const STORE_REGISTROS      = 'registros'
export const STORE_MEDICOES       = 'medicoes'
export const STORE_TIPOS_MEDICAO  = 'tipos_medicao'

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

// -------------------------------------------------------------
//  API — Medições
// -------------------------------------------------------------

export const addMedicao          = (m)  => dbAdd(STORE_MEDICOES, m)
export const getMedicoesPorTipo  = (t)  => dbGetByIndex(STORE_MEDICOES, 'tipo', t)

// -------------------------------------------------------------
//  API — Calendário (leitura de todos os registros de qualquer store)
// -------------------------------------------------------------

export const getAllRegistros = () => dbGetAll(STORE_REGISTROS)
export const getAllMedicoes  = () => dbGetAll(STORE_MEDICOES)

export const getAllTiposMedicao  = ()   => dbGetAll(STORE_TIPOS_MEDICAO)
export const addTipoMedicao      = (t)  => dbAdd(STORE_TIPOS_MEDICAO, t)
export const updateTipoMedicao   = (t)  => dbPut(STORE_TIPOS_MEDICAO, t)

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
