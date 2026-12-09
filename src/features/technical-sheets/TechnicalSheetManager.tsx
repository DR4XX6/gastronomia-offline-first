import { useEffect, useState } from 'react'
import {
    listIngredients,
    listRecipes,
    listRecipeIngredients,
    listCostingSettings,
    getRecipeDetails,
    saveRecipeDetails,
} from '../../db/database'

import { buildRecipeCostPreview } from '../../domain/costingSettings'
import type { Ingredient } from '../../domain/ingredient'
import type { Recipe } from '../../domain/recipe'
import type { RecipeIngredient } from '../../domain/recipeIngredient'
import type { CostingSnapshot } from '../../domain/costingSettings'
import type { TechnicalSheet, RecipeDetails } from '../../domain/technicalSheet'

import TechnicalSheetPreview from './TechnicalSheetPreview'

interface LoadedRecipe {
    generatedAt: Date
    recipe: Recipe
    ingredients: Ingredient[]
    links: RecipeIngredient[]
    settings: CostingSnapshot
}

const inputStyle =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900'

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : String(error)
}

// La hora se obtiene al cargar o exportar, nunca al renderizar.
function sheetDate(): Date { return new Date() }

async function exportSheet(sheet: TechnicalSheet) {
    const { downloadTechnicalSheetPdf } = await import('./generateTechnicalSheetPdf')
    downloadTechnicalSheetPdf({ ...sheet, generatedAt: sheetDate() })
}

export default function TechnicalSheetManager() {
    const [recipes, setRecipes] = useState<Recipe[]>([])
    const [selectedId, setSelectedId] = useState('')
    const [loaded, setLoaded] = useState<LoadedRecipe | null>(null)

    const [desired, setDesired] = useState('')
    const [preparation, setPreparation] = useState('')
    const [observations, setObservations] = useState('')
    const [savedDetails, setSavedDetails] = useState<RecipeDetails | null>(null)
    const dirty = !!loaded && !!savedDetails && (preparation !== savedDetails.preparation || observations !== savedDetails.observations)

    function canDiscard() {
        return !dirty || window.confirm('Hay cambios sin guardar. ¿Deseas descartarlos?')
    }

    useEffect(() => {
        if (!dirty) return
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
    }, [dirty])

    const [busy, setBusy] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)

    useEffect(() => {
        let active = true

    void listRecipes()
        .then(items => {
        if (!active) return

        setRecipes(items)
        setSelectedId(items[0]?.id ?? '')
    })
    .catch(cause => {
        if (active) setError(errorMessage(cause))
    })
        .finally(() => {
        if (active) setBusy(false)
    })

    return () => {
        active = false
    }
}, [])

async function refreshRecipes() {
    if (busy || !canDiscard()) return

    setBusy(true)
    setError(null)
    setMessage(null)
    setLoaded(null)

    try {
        const items = await listRecipes()
        setRecipes(items)

    if (!items.some(item => item.id === selectedId)) {
        setSelectedId(items[0]?.id ?? '')
        setDesired('')
        setPreparation('')
        setObservations('')
    }
        } catch (cause) {
            setError(errorMessage(cause))
        } finally {
            setBusy(false)
        }
    }

async function loadRecipe() {
    if (!selectedId || busy || !canDiscard()) return

    setBusy(true)
    setError(null)
    setMessage(null)
    setLoaded(null)

    try {
        const [
            currentRecipes,
            ingredients,
            links,
            settings,
            details,
        ] = await Promise.all([
            listRecipes(),
            listIngredients(),
            listRecipeIngredients(selectedId),
            listCostingSettings(),
            getRecipeDetails(selectedId),
        ])

    const recipe = currentRecipes.find(
        item => item.id === selectedId
    )

    if (!recipe) {
        throw new Error('La receta ya no está disponible.')
    }

    setRecipes(currentRecipes)
    setSavedDetails(details)
    setPreparation(details.preparation)
    setObservations(details.observations)

    setLoaded({
        generatedAt: sheetDate(),
        recipe,
        ingredients,
        links,
        settings,
    })
    } catch (cause) {
        setError(errorMessage(cause))
    } finally {
        setBusy(false)
    }
}

const desiredCount =
    desired.trim() === ''
        ? undefined
        : Number(desired)

const preview = loaded
    ? buildRecipeCostPreview(
        loaded.recipe,
        loaded.links,
        loaded.ingredients,
        loaded.settings,
        desiredCount
    )
    : null

const sheet: TechnicalSheet | null =
    loaded && preview?.ready
    ? {
        recipeId: loaded.recipe.id,
        recipeName: loaded.recipe.name,
        preparation,
        observations,
        generatedAt: loaded.generatedAt,
        costing: preview.result,
    }
    : null

// PERSISTENCIA_FICHAS_V5
async function saveDetails() {
    if (!loaded || busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
        const details = await saveRecipeDetails({
            recipeId: loaded.recipe.id, preparation, observations,
        })
        setSavedDetails(details)
        setPreparation(details.preparation)
        setObservations(details.observations)
        setMessage('Procedimiento y observaciones guardados en SQLite.')
    } catch (cause) { setError(errorMessage(cause)) }
    finally { setBusy(false) }
}

async function downloadPdf() {
    if (!sheet || busy) return

    setBusy(true)
    setError(null)
    setMessage(null)

    try {
        await exportSheet(sheet)

    setMessage('PDF generado. Revisa tus descargas.')
    } catch (cause) {
    setError(errorMessage(cause))
    } finally {
    setBusy(false)
    }
}

return (
    <section
        id="technical-sheets"
        aria-labelledby="technical-sheets-title"
        className="mt-8 rounded-2xl bg-white p-5 shadow-sm sm:p-6"
    >
    <h2
        id="technical-sheets-title"
        className="text-2xl font-bold text-slate-900"
    >
        Fichas técnicas gastronómicas
    </h2>

    <p className="mt-2 text-sm text-slate-600">
        Consulta tus recetas y genera fichas técnicas
        profesionales en PDF directamente desde tu dispositivo.
    </p>

    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <label
            htmlFor="technical-recipe"
            className="text-sm font-semibold text-slate-700"
        >
            Seleccionar receta
        </label>

        <select
            id="technical-recipe"
            className={`mt-2 ${inputStyle}`}
            value={selectedId}
            disabled={busy}
            onChange={event => {
                if (!canDiscard()) return
                setSavedDetails(null)
                setSelectedId(event.target.value)
                setLoaded(null)
                setDesired('')
                setPreparation('')
                setObservations('')
                setError(null)
                setMessage(null)
        }}
        >
        {recipes.length === 0 && (
            <option value="">Sin recetas disponibles</option>
        )}

        {recipes.map(recipe => (
            <option key={recipe.id} value={recipe.id}>
                {recipe.name}
            </option>
        ))}
        </select>

        <div className="mt-3 flex flex-wrap gap-3">
            <button
                type="button"
                disabled={busy}
                onClick={() => void refreshRecipes()}
                className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
            >
            Actualizar recetas
            </button>

            <button
                type="button"
                disabled={busy || !selectedId}
                onClick={() => void loadRecipe()}
                className="rounded-lg bg-[#173D32] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
                Cargar ficha técnica
            </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
            Si modificas ingredientes, precios o recetas,
            vuelve a cargar la ficha antes de exportarla.
        </p>
    </div>

    {busy && (
        <p role="status" className="mt-3 text-sm text-slate-600">
            Procesando información...
        </p>
    )}

    {error && (
        <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
            {error}
        </p>
    )}

    {loaded && (
        <fieldset disabled={busy} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold text-slate-700">
                Porciones deseadas

            <input
                type="number"
                min="1"
                step="1"
                value={desired}
                placeholder="Usar porciones base"
                className={`mt-2 ${inputStyle}`}
                onChange={event => {
                    setDesired(event.target.value)
                    setMessage(null)
            }}
            />
        </label>

        <label className="block text-sm font-semibold text-slate-700">
            Procedimiento de preparación

            <textarea
                rows={5}
                maxLength={20000}
                value={preparation}
                placeholder="Describe los pasos de preparación..."
                className={`mt-2 ${inputStyle}`}
                onChange={event => {
                    setPreparation(event.target.value)
                    setMessage(null)
                }}
            />
            </label>

        <label className="block text-sm font-semibold text-slate-700">
            Observaciones

            <textarea
                rows={3}
                maxLength={10000}
                value={observations}
                placeholder="Recomendaciones, técnicas o notas adicionales..."
                className={`mt-2 ${inputStyle}`}
                onChange={event => {
                    setObservations(event.target.value)
                    setMessage(null)
                }}
            />
        </label>

        <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || !dirty}
                onClick={() => void saveDetails()}
                className="rounded-lg bg-[#173D32] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Guardar procedimiento y observaciones
            </button>
            <span role="status" className={dirty ? 'text-xs text-amber-700' : 'text-xs text-slate-600'}>
                {dirty ? 'Cambios sin guardar. El PDF incluye el texto actual.' : savedDetails?.updatedAt ? 'Textos guardados en SQLite.' : 'Sin textos registrados.'}
            </span>
        </div>
        <p className="text-xs text-slate-500">Las porciones deseadas son una simulación y no modifican las porciones base.</p>
        </fieldset>
    )}

    {preview && !preview.ready && (
        <div className="mt-5 rounded-xl bg-amber-50 p-4 text-amber-900">
            <p className="font-semibold">
                Completa los datos de costeo para generar la ficha.
            </p>

            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {preview.missing.map((item, index) => (
                <li key={index}>{item}</li>
                ))}
            </ul>
            </div>
        )}

        {sheet && (
            <>
            <TechnicalSheetPreview sheet={sheet} />

            <button
                type="button"
                disabled={busy}
                onClick={() => void downloadPdf()}
                className="mt-5 w-full rounded-xl bg-[#173D32] px-6 py-3 font-semibold text-white hover:bg-[#245344] disabled:opacity-50 sm:w-auto"
            >
                Descargar ficha técnica PDF
            </button>
            </>
        )}

        {message && (
            <p
            role="status"
            className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800"
            >
            {message}
            </p>
        )}
        </section>
    )
}
