import { useState } from 'react'
import { exportDatabaseBackup } from '../../db/database'

export default function BackupManager() {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    async function downloadBackup() {
        if (busy) return
        setBusy(true)
        setError('')
        setMessage('')
        let url: string | undefined
        try {
            const bytes = await exportDatabaseBackup()
            if (bytes.length < 100 || new TextDecoder().decode(bytes.slice(0, 16)) !== 'SQLite format 3\u0000') {
                throw new Error('El encabezado del respaldo SQLite no es válido')
            }
            const copy = Uint8Array.from(bytes)
            const blob = new Blob([copy.buffer], { type: 'application/vnd.sqlite3' })
            const date = new Date().toISOString().replace(/[:.]/g, '-')
            const filename = `gestor-gastronomico-${date}.sqlite3`
            url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = filename
            document.body.appendChild(link)
            try { link.click() } finally { link.remove() }
            setMessage(`Respaldo generado. Revisa tus descargas: ${filename}`)
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause))
        } finally {
            if (url) {
                const objectUrl = url
                window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000)
            }
            setBusy(false)
        }
    }

    return (
        <section aria-labelledby="backup-title" className="mt-8 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-green-700">Protección de datos</p>
            <h2 id="backup-title" className="mt-2 text-2xl font-bold text-slate-900">Respaldo de información</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Descarga una copia de seguridad de tus ingredientes, recetas, precios y configuraciones de costeo almacenados localmente.
            </p>
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-800">Copia de seguridad SQLite</h3>
                <p className="mt-2 text-sm text-slate-600">La exportación funciona sin conexión a Internet y no modifica tus registros.</p>
                <button type="button" disabled={busy} onClick={() => void downloadBackup()}
                    className="mt-4 rounded-xl bg-[#173D32] px-5 py-3 font-semibold text-white hover:bg-[#245344] disabled:opacity-50">
                    {busy ? 'Generando respaldo...' : 'Descargar copia de seguridad'}
                </button>
            </div>
            {message && <p role="status" className="mt-4 break-all rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <p className="mt-4 text-xs text-slate-500">
                Conserva tus respaldos fuera del navegador. El archivo contiene tus datos locales sin cifrado. La restauración se habilitará posteriormente.
            </p>
        </section>
    )
}
