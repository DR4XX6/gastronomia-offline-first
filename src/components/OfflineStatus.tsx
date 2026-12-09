import { useEffect, useRef, useState } from 'react'

type WorkerState = 'preparing' | 'ready' | 'unavailable' | 'error'
type OfflineReply = { type: string; ready: boolean; revision?: string }
type ApplyReply = { ok: boolean; message?: string }
const buildRevision = () => document.querySelector<HTMLMetaElement>('meta[name="gg-build-revision"]')?.content ?? null

// GG_PWA_UPDATE_V1: no recargar automáticamente mientras se editan datos.
export default function OfflineStatus({ locked = false }: { locked?: boolean }) {
  const [online, setOnline] = useState(navigator.onLine)
  const [workerState, setWorkerState] = useState<WorkerState>(() =>
    import.meta.env.PROD && 'serviceWorker' in navigator ? 'preparing' : 'unavailable'
  )
  const [revision, setRevision] = useState<string | null>(null)
  const [available, setAvailable] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [checking, setChecking] = useState(false)
  const [applying, setApplying] = useState(false)
  const [notice, setNotice] = useState('')
  const reg = useRef<ServiceWorkerRegistration | null>(null)
  const checkRef = useRef<((manual: boolean) => void) | null>(null)
  const applyRef = useRef(false)
  const applyCleanup = useRef<(() => void) | null>(null)
  const dismissedWorker = useRef<ServiceWorker | null>(null)

  useEffect(() => {
    let active = true
    const sw = navigator.serviceWorker
    const refreshNetwork = () => { if (active) setOnline(navigator.onLine) }
    window.addEventListener('online', refreshNetwork)
    window.addEventListener('offline', refreshNetwork)
    const cleanupNetwork = () => {
      window.removeEventListener('online', refreshNetwork)
      window.removeEventListener('offline', refreshNetwork)
    }
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
      return () => { active = false; cleanupNetwork() }
    }
    let previousController = sw.controller
    let verifyCleanup: (() => void) | undefined
    let registration: ServiceWorkerRegistration | null = null
    let observed: ServiceWorker | null = null
    let observedListener: (() => void) | null = null
    let lastCheck = 0
    let inFlight = false

    const refreshController = () => {
      verifyCleanup?.()
      if (!active) return
      const controller = sw.controller
      setWorkerState('preparing'); setRevision(null)
      if (!controller) return
      const channel = new MessageChannel()
      const close = () => { window.clearTimeout(timer); channel.port1.close() }
      const timer = window.setTimeout(() => { close(); if (active) setWorkerState('error') }, 5000)
      verifyCleanup = close
      channel.port1.onmessage = (event: MessageEvent<OfflineReply>) => {
        close()
        if (!active || sw.controller !== controller) return
        const reply = event.data
        if (reply?.type === 'OFFLINE_STATUS' && reply.ready && typeof reply.revision === 'string') {
          setRevision(reply.revision); setWorkerState('ready')
        } else setWorkerState('error')
      }
      try { controller.postMessage({ type: 'VERIFY_OFFLINE' }, [channel.port2]) }
      catch { close(); if (active) setWorkerState('error') }
    }
    const syncWaiting = () => {
      if (!active) return
      const waiting = registration?.waiting ?? null
      setAvailable(!!waiting)
      if (waiting && dismissedWorker.current !== waiting) setDismissed(false)
    }
    const observeInstalling = () => {
      if (observed && observedListener) observed.removeEventListener('statechange', observedListener)
      observed = registration?.installing ?? null
      if (observed) {
        observedListener = () => {
          syncWaiting()
          if (active && observed?.state === 'redundant' && !registration?.waiting) {
            setNotice('No se completó la descarga de la actualización. Puedes intentarlo de nuevo con conexión.')
          }
        }
        observed.addEventListener('statechange', observedListener)
      }
      syncWaiting()
    }
    const onController = () => {
      if (!active) return
      const changed = previousController !== sw.controller
      const wasControlled = !!previousController
      previousController = sw.controller
      if (changed && applyRef.current) {
        applyCleanup.current?.(); applyRef.current = false
        window.location.reload(); return
      }
      if (changed && wasControlled) {
        setDismissed(false)
        setNotice('La versión activa ha cambiado. Guarda tu trabajo antes de recargar.')
      }
      syncWaiting(); refreshController()
    }
    async function check(manual: boolean) {
      if (!registration || !active || inFlight) return
      if (!navigator.onLine) { if (manual) setNotice('Conéctate a Internet para buscar actualizaciones.'); return }
      if (!manual && Date.now() - lastCheck < 60000) return
      lastCheck = Date.now(); inFlight = true
      if (manual) { setChecking(true); setNotice(''); setDismissed(false) }
      try {
        await registration.update()
        if (active) {
          syncWaiting()
          if (manual && !registration.waiting && !registration.installing) setNotice('No se encontró una actualización pendiente.')
        }
      } catch { if (active && manual) setNotice('No fue posible buscar actualizaciones. Puedes seguir trabajando sin conexión.') }
      finally { inFlight = false; if (active) setChecking(false) }
    }
    const onOnline = () => { void check(false) }
    const onFocus = () => { void check(false) }
    const onVisible = () => { if (document.visibilityState === 'visible') void check(false) }
    checkRef.current = manual => { void check(manual) }
    sw.addEventListener('controllerchange', onController)
    window.addEventListener('online', onOnline)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    // La comprobación inicial espera a un registro activo del navegador.
    void sw.ready.then(refreshController)
    void sw.register(`${import.meta.env.BASE_URL}service-worker.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
      .then(value => {
        if (!active) return
        registration = value; reg.current = value
        value.addEventListener('updatefound', observeInstalling)
        observeInstalling(); refreshController(); void check(false)
      })
      .catch(() => { if (active && !sw.controller) setWorkerState('error') })
    return () => {
      active = false; cleanupNetwork(); verifyCleanup?.(); applyCleanup.current?.()
      applyRef.current = false; reg.current = null; checkRef.current = null
      sw.removeEventListener('controllerchange', onController)
      registration?.removeEventListener('updatefound', observeInstalling)
      if (observed && observedListener) observed.removeEventListener('statechange', observedListener)
      window.removeEventListener('online', onOnline); window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const mismatch = !!revision && !!buildRevision() && revision !== buildRevision()
  const ready = workerState === 'ready' && !mismatch
  const supported = workerState !== 'unavailable'
  function applyUpdate() {
    if (applyRef.current || locked) return
    if (!window.confirm('Guarda los formularios y termina cualquier operación en curso. Cierra otras pestañas de esta aplicación. ¿Actualizar y recargar ahora?')) return
    const waiting = reg.current?.waiting
    if (!waiting) { window.location.reload(); return }
    applyRef.current = true; setApplying(true); setNotice('')
    const channel = new MessageChannel()
    const close = () => { window.clearTimeout(timer); channel.port1.close(); applyCleanup.current = null }
    const fail = (message: string) => { close(); applyRef.current = false; setApplying(false); setNotice(message) }
    const timer = window.setTimeout(() => fail('No se confirmó la activación. Comprueba la actualización y vuelve a intentarlo.'), 20000)
    applyCleanup.current = close
    channel.port1.onmessage = (event: MessageEvent<ApplyReply>) => {
      if (!event.data?.ok) fail(event.data?.message ?? 'No se pudo activar la actualización.')
    }
    try { waiting.postMessage({ type: 'APPLY_UPDATE' }, [channel.port2]) }
    catch { fail('No se pudo enviar la solicitud de actualización.') }
  }
  const message = mismatch ? 'La interfaz abierta no corresponde a la caché activa. Guarda tus cambios y recarga.'
    : ready ? 'Archivos de la aplicación disponibles localmente para volver a abrirla sin red.'
    : workerState === 'unavailable' ? 'Para activar la PWA, utiliza la versión de producción en localhost o HTTPS.'
    : workerState === 'error' ? 'No se pudo verificar el precaché. Conéctate y busca actualizaciones.'
    : 'Preparando y verificando los archivos para trabajar sin conexión.'
  const showUpdate = mismatch || (available && !dismissed)
  return (
    <div className="space-y-3">
      <div role="status" aria-live="polite" className={'mt-6 rounded-xl border px-4 py-3 text-sm text-slate-800 ' + (ready ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50')}>
        <p className="font-semibold">{online ? 'Red detectada' : 'Sin conexión a la red'} · {ready ? 'PWA lista para uso sin internet' : 'Preparación offline pendiente'}</p>
        <p className="mt-1">{message}</p>
        {revision && <p className="mt-1 text-xs text-slate-600">{ready ? 'Caché verificada' : 'Caché activa'}: {revision}</p>}
        {supported && <button type="button" disabled={checking || applying || !online} onClick={() => checkRef.current?.(true)} className="mt-2 rounded-lg border border-[#c8a96b] bg-[#f8f4ec] px-3 py-2 font-semibold text-[#6e2132] disabled:opacity-50">{checking ? 'Buscando…' : 'Buscar actualizaciones'}</button>}
        {!showUpdate && available && <button type="button" onClick={() => setDismissed(false)} className="ml-2 mt-2 underline text-[#6e2132]">Ver actualización pendiente</button>}
      </div>
      {showUpdate && <section aria-label="Actualización de la aplicación" className="rounded-xl border border-[#c8a96b] bg-[#f8f4ec] p-4 shadow-sm">
        <h2 className="font-serif text-lg font-bold text-[#4a1421]">{available ? 'Nueva versión disponible' : 'Recarga pendiente'}</h2>
        <p className="mt-1 text-sm text-slate-700">Guarda tus cambios y termina las operaciones en curso antes de continuar. Cierra las demás pestañas de la aplicación.</p>
        {locked && <p className="mt-2 text-sm text-amber-900">Termina la restauración y recarga antes de aplicar otra actualización.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {!mismatch && <button type="button" disabled={applying} onClick={() => { dismissedWorker.current = reg.current?.waiting ?? null; setDismissed(true) }} className="rounded-lg border border-[#c8a96b] px-4 py-2 text-sm text-[#6e2132]">Más tarde</button>}
          <button type="button" disabled={applying || locked} onClick={applyUpdate} className="rounded-lg bg-[#6e2132] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{applying ? 'Actualizando…' : available ? 'Actualizar aplicación' : 'Recargar aplicación'}</button>
        </div>
      </section>}
      {notice && <p role="status" className="rounded-lg border border-[#c8a96b] bg-[#f8f4ec] p-3 text-sm text-[#4a1421]">{notice}</p>}
    </div>
  )
}
