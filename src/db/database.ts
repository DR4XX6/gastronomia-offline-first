import type { RestoreSummary } from './restoreData'
import type { RecipeDetails, RecipeDetailsInput } from '../domain/technicalSheet'
import type { Ingredient } from '../domain/ingredient'
import type { Recipe } from '../domain/recipe'
import type { RecipeIngredient } from '../domain/recipeIngredient'
import type { CostingCommand, CostingSnapshot } from '../domain/costingSettings'

type DatabaseMessage =
        | {
            type: 'database-ready'
            version: string
            firstWriteAt: string
        }
    | {
            type: 'database-error'
            message: string
        }
    | {
            type: 'ingredients-result'
            requestId: number
            ingredients: Ingredient[]
        }
    | {
            type: 'ingredients-error'
            requestId: number
            message: string
        }
    | {
            type: 'recipes-result'
            requestId: number
            recipes: Recipe[]
        }
    | {
            type: 'recipes-error'
            requestId: number
            message: string
        }
    | {
            type: 'recipe-ingredients-result'
            requestId: number
            recipeIngredients: RecipeIngredient[]
        }
    | {
            type: 'recipe-ingredients-error'
            requestId: number
            message: string
        }
    | { type: 'costing-result'; requestId: number; snapshot: CostingSnapshot }
    | { type: 'costing-error'; requestId: number; message: string }
    | { type: 'backup-result'; requestId: number; bytes: Uint8Array }
    | { type: 'backup-error'; requestId: number; message: string }
    | { type: 'details-result'; requestId: number; details: RecipeDetails }
    | { type: 'details-error'; requestId: number; message: string }
    | { type: 'restore-result'; requestId: number; summary: RestoreSummary }
    | { type: 'restore-error'; requestId: number; message: string }

type IngredientCommand =
    | { type: 'ingredients:list' }
    | { type: 'ingredients:add'; ingredient: Ingredient }
    | { type: 'ingredients:update'; id: string; name: string }
    | { type: 'ingredients:delete'; id: string }

type RecipeCommand =
    | { type: 'recipes:list' }
    | { type: 'recipes:add'; recipe: Recipe }
    | { type: 'recipes:update'; id: string; name: string }
    | { type: 'recipes:delete'; id: string }

type RecipeIngredientCommand =
    | { type: 'recipe-ingredients:list'; recipeId: string }
    | { type: 'recipe-ingredients:add'; recipeIngredient: RecipeIngredient }
    | { type: 'recipe-ingredients:delete'; id: string; recipeId: string }

type PendingRequest =
    | { kind: 'restore'; resolve: (summary: RestoreSummary) => void; reject: (error: Error) => void }
    | { kind: 'details'; resolve: (details: RecipeDetails) => void; reject: (error: Error) => void }
    | {
          kind: 'backup'
          resolve: (bytes: Uint8Array) => void
          reject: (error: Error) => void
      }
    | {
            kind: 'costing'
            resolve: (snapshot: CostingSnapshot) => void
            reject: (error: Error) => void
    }
    | {
            kind: 'ingredients'
            resolve: (ingredients: Ingredient[]) => void
            reject: (error: Error) => void
    }
    | {
            kind: 'recipes'
            resolve: (recipes: Recipe[]) => void
            reject: (error: Error) => void
    }
    | {
            kind: 'recipeIngredients'
            resolve: (recipeIngredients: RecipeIngredient[]) => void
            reject: (error: Error) => void
    }

let worker: Worker | null = null
let databasePromise: Promise<string> | null = null
let nextRequestId = 0

const pendingRequests = new Map<number, PendingRequest>()

function handleWorkerFailure(error: Error) {
    for (const request of pendingRequests.values()) {
        request.reject(error)
    }

    pendingRequests.clear()
    worker?.terminate()
    worker = null
    databasePromise = null
}

export function initializeLocalDatabase(): Promise<string> {
    if (databasePromise) {
        return databasePromise
    }

    databasePromise = new Promise<string>((resolve, reject) => {
        try {
            const currentWorker = new Worker(
                new URL('./sqlite.worker.ts', import.meta.url),
                { type: 'module' }
            )

            worker = currentWorker

            currentWorker.onmessage = (
                event: MessageEvent<DatabaseMessage>
            ) => {
                const message = event.data

                if (message.type === 'database-ready') {
                    console.log('SQLite preparado:', message.version)
                    console.log(
                        'Primer registro persistente:',
                        message.firstWriteAt
                    )
                    resolve(message.version)
                    return
                }

                if (message.type === 'database-error') {
                    const error = new Error(message.message)
                    reject(error)
                    handleWorkerFailure(error)
                    return
                }

                const request = pendingRequests.get(message.requestId)
                if (!request) return

                pendingRequests.delete(message.requestId)

                if (request.kind === 'restore') {
                    if (message.type === 'restore-result') request.resolve(message.summary)
                    else if (message.type === 'restore-error') request.reject(new Error(message.message))
                    else request.reject(new Error('Respuesta inesperada de restauración'))
                } else if (request.kind === 'details') {
                    if (message.type === 'details-result') request.resolve(message.details)
                    else if (message.type === 'details-error') request.reject(new Error(message.message))
                    else request.reject(new Error('Respuesta inesperada de la ficha técnica'))
                } else if (request.kind === 'backup') {
                    if (message.type === 'backup-result' && message.bytes instanceof Uint8Array) {
                        request.resolve(message.bytes)
                    } else if (message.type === 'backup-error') {
                        request.reject(new Error(message.message))
                    } else {
                        request.reject(new Error('Respuesta inesperada del respaldo'))
                    }
                } else if (request.kind === 'costing') {
                    if (message.type === 'costing-result') {
                        request.resolve(message.snapshot)
                    } else if (message.type === 'costing-error') {
                        request.reject(new Error(message.message))
                    } else {
                        request.reject(new Error('Respuesta inesperada de costeos'))
                    }
                } else if (request.kind === 'ingredients') {
                    if (message.type === 'ingredients-result') {
                        request.resolve(message.ingredients)
                    } else if (message.type === 'ingredients-error') {
                        request.reject(new Error(message.message))
                    } else {
                        request.reject(
                            new Error('Respuesta inesperada para ingredientes')
                        )
                    }
                } else if (request.kind === 'recipes') {
                    if (message.type === 'recipes-result') {
                        request.resolve(message.recipes)
                    } else if (message.type === 'recipes-error') {
                        request.reject(new Error(message.message))
                    } else {
                        request.reject(
                            new Error('Respuesta inesperada para recetas')
                        )
                    }
                } else {
                    if (message.type === 'recipe-ingredients-result') {
                        request.resolve(message.recipeIngredients)
                    } else if (message.type === 'recipe-ingredients-error') {
                        request.reject(new Error(message.message))
                    } else {
                        request.reject(
                            new Error('Respuesta inesperada para asociaciones')
                        )
                    }
                }
            }

            currentWorker.onerror = (event) => {
                const error = new Error(
                    event.message || 'Error del Web Worker'
                )
                reject(error)
                handleWorkerFailure(error)
            }
        } catch (error) {
            databasePromise = null
            reject(error)
        }
    })

    return databasePromise
}

async function sendIngredientRequest(
    command: IngredientCommand
): Promise<Ingredient[]> {
    await initializeLocalDatabase()

    return new Promise<Ingredient[]>((resolve, reject) => {
        if (!worker) {
            reject(new Error('SQLite no está disponible'))
            return
        }

        const requestId = ++nextRequestId
        pendingRequests.set(requestId, {
            kind: 'ingredients',
            resolve,
            reject,
        })

        try {
            worker.postMessage({ ...command, requestId })
        } catch (error) {
            pendingRequests.delete(requestId)
            reject(
                error instanceof Error ? error : new Error(String(error))
            )
        }
    })
}

async function sendRecipeRequest(
    command: RecipeCommand
): Promise<Recipe[]> {
    await initializeLocalDatabase()

    return new Promise<Recipe[]>((resolve, reject) => {
        if (!worker) {
            reject(new Error('SQLite no está disponible'))
            return
        }

        const requestId = ++nextRequestId
        pendingRequests.set(requestId, {
            kind: 'recipes',
            resolve,
            reject,
        })

        try {
            worker.postMessage({ ...command, requestId })
        } catch (error) {
            pendingRequests.delete(requestId)
            reject(
                error instanceof Error ? error : new Error(String(error))
            )
        }
    })
}

async function sendRecipeIngredientRequest(
    command: RecipeIngredientCommand
): Promise<RecipeIngredient[]> {
    await initializeLocalDatabase()

    return new Promise<RecipeIngredient[]>((resolve, reject) => {
        if (!worker) {
            reject(new Error('SQLite no está disponible'))
            return
        }

        const requestId = ++nextRequestId
        pendingRequests.set(requestId, {
            kind: 'recipeIngredients',
            resolve,
            reject,
        })

        try {
            worker.postMessage({ ...command, requestId })
        } catch (error) {
            pendingRequests.delete(requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })
}

// Operaciones existentes de ingredientes
export function listIngredients(): Promise<Ingredient[]> {
    return sendIngredientRequest({ type: 'ingredients:list' })
}

export function addIngredient(name: string): Promise<Ingredient[]> {
    const cleanName = name.trim()

    if (!cleanName) {
        return Promise.reject(
            new Error('El nombre del ingrediente es obligatorio')
        )
    }

    return sendIngredientRequest({
        type: 'ingredients:add',
        ingredient: {
            id: crypto.randomUUID(),
            name: cleanName,
        },
    })
}

export function updateIngredient(
    id: string,
    name: string
): Promise<Ingredient[]> {
    const cleanId = id.trim()
    const cleanName = name.trim()

    if (!cleanId || !cleanName) {
        return Promise.reject(
            new Error('El identificador y el nombre son obligatorios')
        )
    }

    return sendIngredientRequest({
        type: 'ingredients:update',
        id: cleanId,
        name: cleanName,
    })
}

export function deleteIngredient(id: string): Promise<Ingredient[]> {
    const cleanId = id.trim()

    if (!cleanId) {
        return Promise.reject(
            new Error('El identificador es obligatorio')
        )
    }

    return sendIngredientRequest({
        type: 'ingredients:delete',
        id: cleanId,
    })
}

// Nuevas operaciones de recetas
export function listRecipes(): Promise<Recipe[]> {
    return sendRecipeRequest({ type: 'recipes:list' })
}

export function addRecipe(name: string): Promise<Recipe[]> {
    const cleanName = name.trim()

    if (!cleanName) {
        return Promise.reject(
            new Error('El nombre de la receta es obligatorio')
        )
    }

    return sendRecipeRequest({
        type: 'recipes:add',
        recipe: {
            id: crypto.randomUUID(),
            name: cleanName,
        },
    })
}

export function updateRecipe(
    id: string,
    name: string
): Promise<Recipe[]> {
    const cleanId = id.trim()
    const cleanName = name.trim()

    if (!cleanId || !cleanName) {
        return Promise.reject(
            new Error('El identificador y el nombre son obligatorios')
        )
    }

    return sendRecipeRequest({
        type: 'recipes:update',
        id: cleanId,
        name: cleanName,
    })
}

export function deleteRecipe(id: string): Promise<Recipe[]> {
    const cleanId = id.trim()

    if (!cleanId) {
        return Promise.reject(
            new Error('El identificador es obligatorio')
        )
    }

    return sendRecipeRequest({
        type: 'recipes:delete',
        id: cleanId,
    })
}

// Asociaciones entre recetas e ingredientes
export function listRecipeIngredients(
    recipeId: string
): Promise<RecipeIngredient[]> {
    const cleanRecipeId = recipeId.trim()
    if (!cleanRecipeId) {
        return Promise.reject(new Error('La receta es obligatoria'))
    }
    return sendRecipeIngredientRequest({
        type: 'recipe-ingredients:list',
        recipeId: cleanRecipeId,
    })
}

export function addRecipeIngredient(
    recipeId: string,
    ingredientId: string
): Promise<RecipeIngredient[]> {
    const cleanRecipeId = recipeId.trim()
    const cleanIngredientId = ingredientId.trim()
    if (!cleanRecipeId || !cleanIngredientId) {
        return Promise.reject(
            new Error('La receta y el ingrediente son obligatorios')
        )
    }
    return sendRecipeIngredientRequest({
        type: 'recipe-ingredients:add',
        recipeIngredient: {
            id: crypto.randomUUID(),
            recipeId: cleanRecipeId,
            ingredientId: cleanIngredientId,
        },
    })
}

export function deleteRecipeIngredient(
    recipeId: string,
    id: string
): Promise<RecipeIngredient[]> {
    const cleanRecipeId = recipeId.trim()
    const cleanId = id.trim()
    if (!cleanRecipeId || !cleanId) {
        return Promise.reject(
            new Error('La receta y la asociación son obligatorias')
        )
    }
    return sendRecipeIngredientRequest({
        type: 'recipe-ingredients:delete',
        id: cleanId,
        recipeId: cleanRecipeId,
    })
}


/** API local de costeos; usa el mismo Worker y OPFS que los demás módulos. */
export async function sendCostingRequest(command: CostingCommand): Promise<CostingSnapshot> {
    await initializeLocalDatabase()
    return new Promise<CostingSnapshot>((resolve, reject) => {
        if (!worker) {
            reject(new Error('SQLite no está disponible'))
            return
        }
        const requestId = ++nextRequestId
        pendingRequests.set(requestId, { kind: 'costing', resolve, reject })
        try {
            worker.postMessage({ ...command, requestId })
        } catch (error) {
            pendingRequests.delete(requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })
}

export function listCostingSettings(): Promise<CostingSnapshot> {
    return sendCostingRequest({ type: 'costing:list' })
}

/** Exporta una instantánea de SQLite usando el Worker existente. */
export async function exportDatabaseBackup(): Promise<Uint8Array> {
    await initializeLocalDatabase()
    return new Promise<Uint8Array>((resolve, reject) => {
        if (!worker) {
            reject(new Error('SQLite no está disponible'))
            return
        }
        const requestId = ++nextRequestId
        pendingRequests.set(requestId, { kind: 'backup', resolve, reject })
        try {
            worker.postMessage({ type: 'backup:export', requestId })
        } catch (error) {
            pendingRequests.delete(requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })
}

// PERSISTENCIA_FICHAS_V5
type DetailsCommand =
    | { type: 'details:get'; recipeId: string }
    | { type: 'details:save'; data: RecipeDetailsInput }

async function sendDetailsRequest(command: DetailsCommand): Promise<RecipeDetails> {
    await initializeLocalDatabase()
    return new Promise<RecipeDetails>((resolve, reject) => {
        if (!worker) { reject(new Error('SQLite no está disponible')); return }
        const requestId = ++nextRequestId
        pendingRequests.set(requestId, { kind: 'details', resolve, reject })
        try { worker.postMessage({ ...command, requestId }) }
        catch (error) {
            pendingRequests.delete(requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })
}

export async function getRecipeDetails(recipeId: string): Promise<RecipeDetails> {
    if (!recipeId.trim()) throw new Error('La receta es obligatoria')
    return sendDetailsRequest({ type: 'details:get', recipeId: recipeId.trim() })
}

export async function saveRecipeDetails(data: RecipeDetailsInput): Promise<RecipeDetails> {
    if (!data.recipeId.trim()) throw new Error('La receta es obligatoria')
    if (typeof data.preparation !== 'string' || typeof data.observations !== 'string' || data.preparation.length > 20000 || data.observations.length > 10000) throw new Error('Textos inválidos o demasiado extensos')
    return sendDetailsRequest({ type: 'details:save', data: { ...data, recipeId: data.recipeId.trim() } })
}

// RESTAURACION_V5
async function sendRestoreRequest(command: { type: 'restore:inspect'; bytes: Uint8Array } | { type: 'restore:apply'; bytes: Uint8Array; preventive: Uint8Array }): Promise<RestoreSummary> {
    await initializeLocalDatabase()
    return new Promise<RestoreSummary>((resolve, reject) => {
        if (!worker) { reject(new Error('SQLite no está disponible')); return }
        const requestId = ++nextRequestId
        pendingRequests.set(requestId, { kind: 'restore', resolve, reject })
        try { worker.postMessage({ ...command, requestId }) }
        catch (error) {
            pendingRequests.delete(requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })
}
export function inspectDatabaseBackup(bytes: Uint8Array): Promise<RestoreSummary> {
    return sendRestoreRequest({ type: 'restore:inspect', bytes })
}
export function restoreDatabaseBackup(bytes: Uint8Array, preventive: Uint8Array): Promise<RestoreSummary> {
    return sendRestoreRequest({ type: 'restore:apply', bytes, preventive })
}
