const CACHE_NAME = 'app-cache-v13'
// Lista de todos os ativos estáticos que DEVEM ser baixados no primeiro acesso
const FILES_TO_CACHE = [
    '/',
    'index.html',
    'css/style.css',
    'js/app.js',
    'js/theme.js',
    'js/db.js',
    'js/nav.js',
    'js/remedios.js',
    'js/medicoes.js',
    'js/calendario.js',
    'js/acompanhamento.js',
    'js/medicos.js',
    'js/exames.js',
    'js/arquivo.js',
    'js/vendor/fflate.mjs',
    'js/notificacoes.js',
    'js/utils.js',
    'manifest.json',
    // Ícones light
    'assets/light/remedios.png',
    'assets/light/medicoes.png',
    'assets/light/exames.png',
    'assets/light/medicos.png',
    'assets/light/calendario.png',
    'assets/light/arquivo.png',
    // Ícones dark
    'assets/dark/remedios.png',
    'assets/dark/medicoes.png',
    'assets/dark/exames.png',
    'assets/dark/medicos.png',
    'assets/dark/calendario.png',
    'assets/dark/arquivo.png',
]

// 1. Instalação: Armazena os arquivos no cache
self.addEventListener('install', event => {
    console.log('[Service Worker] Instalando cache...')
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('[Service Worker] Cache aberto e arquivos armazenados.')
                return cache.addAll(FILES_TO_CACHE)
            })
            .then(() => self.skipWaiting())  // activa imediatamente sem esperar fechar abas
    )
})

// 2. Ativação: Limpa caches antigos e garante que a versão é atualizada
self.addEventListener('activate', event => {
    console.log('[Service Worker] Ativando e limpando caches antigos...')
    const cacheWhitelist = [CACHE_NAME]
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheWhitelist.indexOf(cacheName) === -1) {
                        console.log('[Service Worker] Deletando cache antigo:', cacheName)
                        return caches.delete(cacheName)
                    }
                }))
            }).then(() => self.clients.claim())  // assume control immediately
    )
})
 
// 3. Fetch: estratégia híbrida
//    - JS e CSS: network-first (garante código atualizado)
//    - Tudo mais: cache-first (performance e offline)
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url)
    const isCodeFile = url.pathname.endsWith('.js')
        || url.pathname.endsWith('.css')
        || url.pathname.endsWith('.html')
        || url.pathname === '/'

    if (isCodeFile) {
        // Network-first: tenta a rede, cai no cache se offline
        event.respondWith(
            fetch(event.request)
                .then(response => {
                    // Atualiza o cache com a versão mais recente
                    const clone = response.clone()
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone))
                    return response
                })
                .catch(() => caches.match(event.request))
        )
    } else {
        // Cache-first: serve do cache, busca na rede se não encontrar
        event.respondWith(
            caches.match(event.request)
                .then(response => {
                    if (response) return response
                    return fetch(event.request).catch(() => {
                        console.error('[Service Worker] Falha total de rede e cache.')
                        return new Response('Conteúdo indisponível offline.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain' }
                        })
                    })
                })
        )
    }
})

// 4. Notificationclick: abre o app ao tocar na notificação
self.addEventListener('notificationclick', event => {
    event.notification.close()

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
            // Se o app já está aberto em alguma aba, foca nela
            for (const client of windowClients) {
                if ('focus' in client) return client.focus()
            }
            // Senão, abre uma nova janela
            if (clients.openWindow) return clients.openWindow('/')
        })
    )
})

// 5. Notificationclose: log opcional para analytics futuros
self.addEventListener('notificationclose', event => {
    console.log('[Service Worker] Notificação fechada sem interação:', event.notification.tag)
})
