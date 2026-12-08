import { useEffect, useRef, useState, type ReactNode } from 'react'
import OfflineStatus from '../components/OfflineStatus'
import IngredientManager from '../features/ingredients/IngredientManager'
import { RecipeManager } from '../features/recipes/RecipeManager'
import CostingManager from '../features/costing/CostingManager'
import TechnicalSheetManager from '../features/technical-sheets/TechnicalSheetManager'
import BackupManager from '../features/backup/BackupManager'
import { listIngredients, listRecipes } from '../db/database'
import './gastronomy-theme.css'

const modules = [
    { id: 'home', name: 'Inicio', description: 'Resumen de tu espacio de trabajo.' },
    { id: 'ingredients', name: 'Ingredientes', description: 'Organiza tu catálogo de insumos.' },
    { id: 'recipes', name: 'Recetas', description: 'Crea recetas y vincula sus ingredientes.' },
    { id: 'costing', name: 'Costeo', description: 'Configura precios, cantidades, mermas y porciones.' },
    { id: 'sheets', name: 'Fichas técnicas', description: 'Guarda procedimientos y genera documentos PDF.' },
    { id: 'backup', name: 'Respaldo y restauración', description: 'Protege y recupera tus datos locales.' },
] as const

type Page = typeof modules[number]['id']
type IconName = Page | 'arrow' | 'refresh' | 'brand'

function Icon({ name }: { name: IconName }) {
    const paths: Record<IconName, ReactNode> = {
        home: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
        ingredients: <><path d="M4 10h16l-2 10H6L4 10ZM8 10l4-7 4 7M9 13v4m6-4v4"/></>,
        recipes: <><path d="M5 4h6a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H5zM14 7a3 3 0 0 1 3-3h2v13h-2a3 3 0 0 0-3 3"/></>,
        costing: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h1m6 0h1M8 15h1m6 0h1M8 18h1m6 0h1"/></>,
        sheets: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
        backup: <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/></>,
        arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
        refresh: <path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1"/>,
        brand: <><path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M16 3c-3 3-3 7-3 10h4m0-10v18"/></>,
    }
    return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Dashboard({ active, navigate }: { active: boolean; navigate: (page: Page) => void }) {
    const [counts, setCounts] = useState<{ ingredients: number; recipes: number } | null>(null)
    const [error, setError] = useState('')
    const [refresh, setRefresh] = useState(0)
    useEffect(() => {
        if (!active) return
        let current = true
        void Promise.all([listIngredients(), listRecipes()]).then(([ingredients, recipes]) => {
            if (current) { setCounts({ ingredients: ingredients.length, recipes: recipes.length }); setError('') }
        }).catch((cause: unknown) => {
            if (current) { setCounts(null); setError(cause instanceof Error ? cause.message : String(cause)) }
        })
        return () => { current = false }
    }, [active, refresh])
    return <>
        <section className="gg-hero">
            <div className="gg-hero-copy">
                <p className="gg-eyebrow">GESTIÓN GASTRONÓMICA</p>
                <h2>Tu cocina,<br/> perfectamente organizada.</h2>
                <p>Del ingrediente a la ficha técnica. Crea, calcula y documenta tus recetas desde un espacio de trabajo local.</p>
                <button type="button" className="gg-hero-action" onClick={() => navigate('recipes')}>Explorar recetas <Icon name="arrow"/></button>
            </div>
            <div className="gg-hero-art" aria-hidden="true"><span/><span/><span/><Icon name="brand"/></div>
        </section>
        <div className="gg-section-heading"><h2>Tu espacio en cifras</h2><button type="button" className="gg-refresh" onClick={() => setRefresh(value => value + 1)}><Icon name="refresh"/> Actualizar</button></div>
        {error && <p role="alert" className="gg-error">No se pudo consultar el resumen: {error}</p>}
        <div className="gg-stats" aria-live="polite">
            <div className="gg-glass gg-stat"><span className="gg-icon"><Icon name="ingredients"/></span><p>Ingredientes</p><strong>{counts?.ingredients ?? '—'}</strong><small>En catálogo local</small></div>
            <div className="gg-glass gg-stat"><span className="gg-icon"><Icon name="recipes"/></span><p>Recetas</p><strong>{counts?.recipes ?? '—'}</strong><small>Registradas en SQLite</small></div>
            <div className="gg-glass gg-stat"><span className="gg-icon"><Icon name="sheets"/></span><p>Documentación</p><strong className="gg-word">PDF</strong><small>Generación desde el dispositivo</small></div>
        </div>
        <div className="gg-section-heading"><h2>Accesos rápidos</h2><span>Herramientas de trabajo</span></div>
        <div className="gg-quick-grid">
            {modules.filter(item => item.id !== 'home').map(item => <button key={item.id} type="button" className="gg-glass gg-quick" onClick={() => navigate(item.id)}><span className="gg-icon"><Icon name={item.id}/></span><span><strong>{item.name}</strong><small>{item.description}</small></span><span className="gg-arrow"><Icon name="arrow"/></span></button>)}
        </div>
    </>
}

export default function HomePage() {
    const [page, setPage] = useState<Page>('home')
    const [visited, setVisited] = useState<Page[]>(['home'])
    const [restoreLocked, setRestoreLocked] = useState(false)
    const heading = useRef<HTMLHeadingElement>(null)
    const moved = useRef(false)
    const current = modules.find(item => item.id === page) ?? modules[0]
    function navigate(next: Page) {
        if (next === page || restoreLocked) return
        moved.current = true
        setVisited(old => old.includes(next) ? old : [...old, next])
        setPage(next)
    }
    useEffect(() => {
        if (!moved.current) return
        window.scrollTo(0, 0)
        heading.current?.focus({ preventScroll: true })
    }, [page])

    return <div className="gg-app">
        <aside className="gg-sidebar">
            <div className="gg-brand"><span className="gg-brand-icon"><Icon name="brand"/></span><span><strong>Gestor<br/>Gastronómico</strong><small>OFFLINE-FIRST</small></span></div>
            <p className="gg-nav-label">ESPACIO DE TRABAJO</p>
            <nav className="gg-nav" aria-label="Navegación principal">
                {modules.map(item => <button key={item.id} type="button" aria-current={page === item.id ? 'page' : undefined} disabled={restoreLocked} onClick={() => navigate(item.id)}><Icon name={item.id}/><span>{item.name}</span></button>)}
            </nav>
            <div className="gg-sidebar-footer"><span className="gg-eyebrow">DISEÑADO PARA TU COCINA</span><p>Datos locales · SQLite / OPFS</p><small>Gestor gastronómico académico</small></div>
        </aside>
        <main className="gg-main">
            <header className="gg-top"><div><p className="gg-breadcrumb">ESPACIO DE TRABAJO / {current.name.toUpperCase()}</p><h1 ref={heading} tabIndex={-1}>{current.name}</h1><p>{current.description}</p></div><span className="gg-edition">EDICIÓN ACADÉMICA</span></header>
            <div className="gg-status"><OfflineStatus locked={restoreLocked}/></div>
            <div hidden={page !== 'home'} className="gg-page"><Dashboard active={page === 'home'} navigate={navigate}/></div>
            {visited.includes('ingredients') && <div hidden={page !== 'ingredients'} className="gg-page gg-module"><IngredientManager/></div>}
            {visited.includes('recipes') && <div hidden={page !== 'recipes'} className="gg-page gg-module"><RecipeManager/></div>}
            {visited.includes('costing') && <div hidden={page !== 'costing'} className="gg-page gg-module"><p className="gg-hint">Si cambiaste ingredientes o recetas, utiliza «Actualizar catálogos» antes de calcular.</p><CostingManager/></div>}
            {visited.includes('sheets') && <div hidden={page !== 'sheets'} className="gg-page gg-module"><TechnicalSheetManager/></div>}
            {visited.includes('backup') && <div hidden={page !== 'backup'} className="gg-page gg-module"><BackupManager onRestoreLock={setRestoreLocked}/></div>}
            <footer className="gg-footer">
                <p className="gg-footer-institution">
                    Instituto Tecnológico Superior de Teposcolula
                </p>
                <p className="gg-footer-degree">
                    Licenciatura en Gastronomía
                </p>
                <p className="gg-author-credit">
                    Software desarrollado por el Ingeniero Hugo Lira
                </p>
            </footer>
        </main>
    </div>
}
