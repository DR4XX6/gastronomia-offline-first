import { useState } from 'react'
import { exportDatabaseBackup, inspectDatabaseBackup, restoreDatabaseBackup } from '../../db/database'
import { MAX_BACKUP_BYTES, type RestoreSummary } from '../../db/restoreData'

function downloadBytes(bytes: Uint8Array, prefix: string) {
    const copy = Uint8Array.from(bytes)
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/vnd.sqlite3' }))
    const filename = `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite3`
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    try { link.click() } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    }
    return filename
}
const buttonStyle = 'mt-3 rounded-xl bg-[#173D32] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50'
export default function BackupManager({ onRestoreLock }: { onRestoreLock: (locked: boolean) => void }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [candidate, setCandidate] = useState<{ name: string; bytes: Uint8Array; summary: RestoreSummary } | null>(null)
    const [preventive, setPreventive] = useState<Uint8Array | null>(null)
    const [confirmed, setConfirmed] = useState(false)
    const [restored, setRestored] = useState(false)
    async function run(action: () => Promise<void>) {
        if (busy || restored) return
        setBusy(true); setError(''); setMessage('')
        try { await action() }
        catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
        finally { setBusy(false) }
    }
    async function choose(file: File) {
        setCandidate(null); setPreventive(null); setConfirmed(false)
        await run(async () => {
            if (file.size > MAX_BACKUP_BYTES) throw new Error('El respaldo supera 16 MiB.')
            const bytes = new Uint8Array(await file.arrayBuffer())
            const summary = await inspectDatabaseBackup(bytes)
            setCandidate({ name: file.name, bytes, summary })
        })
    }
    async function apply() {
        if (!candidate || !preventive || !confirmed || busy || restored) return
        if (!window.confirm('Se sustituirán TODOS los registros gastronómicos por los del respaldo. ¿Confirmas la restauración?')) return
        onRestoreLock(true)
        let success = false
        try {
            await run(async () => {
                await restoreDatabaseBackup(candidate.bytes, preventive)
                success = true
                setRestored(true)
                setMessage('Restauración completada. Recarga la aplicación antes de seguir trabajando.')
            })
        } finally {
            if (!success) onRestoreLock(false)
        }
    }
    return (
        <section aria-labelledby="backup-title" className="mt-8 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-green-700">Protección de datos</p>
            <h2 id="backup-title" className="mt-2 text-2xl font-bold text-slate-900">Respaldo de información</h2>
            <p className="mt-2 text-sm text-slate-600">Exporta y recupera tus ingredientes, recetas, costos y fichas técnicas sin conexión.</p>
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-800">Copia de seguridad SQLite</h3>
                <button type="button" disabled={busy || restored} className={buttonStyle} onClick={() => void run(async () => {
                    const filename = downloadBytes(await exportDatabaseBackup(), 'gestor-gastronomico')
                    setMessage('Respaldo generado. Revisa tus descargas: ' + filename)
                })}>Descargar copia de seguridad</button>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-800">Restaurar copia de seguridad</h3>
                <p className="mt-2 text-sm text-amber-800">Esta operación sustituye los registros actuales. Un respaldo v4 no contiene procedimientos ni observaciones.</p>
                <label className="mt-3 block text-sm font-medium">Seleccionar respaldo SQLite (v4 o v5)
                    <input type="file" accept=".sqlite3,.sqlite,.db" disabled={busy || restored} className="gg-file mt-2" aria-describedby="gg-file-help" onChange={event => {
                        const file = event.target.files?.[0]; event.target.value = ''
                        if (file) void choose(file)
                    }}/>
                </label>
                <p id="gg-file-help" className="gg-file-help">Formatos .sqlite3, .sqlite y .db · máximo 16 MiB. Guarda los cambios pendientes antes de restaurar.</p>
                {candidate && !restored && <div className="mt-4 space-y-2 text-sm">
                    <p className="break-all font-semibold">Archivo validado: {candidate.name}</p>
                    <p>Esquema {candidate.summary.schema} · {candidate.summary.ingredients} ingredientes · {candidate.summary.recipes} recetas · {candidate.summary.details} fichas con textos</p>
                    <button type="button" disabled={busy} className={buttonStyle} onClick={() => void run(async () => {
                        setPreventive(null); setConfirmed(false)
                        const bytes = await exportDatabaseBackup()
                        const filename = downloadBytes(bytes, 'preventivo-antes-de-restaurar')
                        setPreventive(bytes)
                        setMessage('Verifica que la copia preventiva se descargó: ' + filename)
                    })}>Descargar respaldo preventivo</button>
                    {preventive && <label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)}/> Confirmo que guardé el respaldo preventivo y deseo reemplazar los datos.</label>}
                    <button type="button" disabled={busy || !confirmed || !preventive} className="mt-3 rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50" onClick={() => void apply()}>Restaurar datos</button>
                </div>}
            </div>
            {busy && <p role="status" className="mt-3 text-sm">Procesando…</p>}
            {message && <p role="status" className="mt-4 break-all rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {restored && <button type="button" className={buttonStyle} onClick={() => window.location.reload()}>Recargar aplicación</button>}
            <p className="mt-4 text-xs text-slate-500">Conserva tus respaldos fuera del navegador. Contienen datos sin cifrado. La restauración conserva el esquema 5 y los metadatos del dispositivo.</p>
        </section>
    )
}
