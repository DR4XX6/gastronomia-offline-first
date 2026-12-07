import type { RecipeCostResult } from './costing'

export interface TechnicalSheet {
    recipeId: string
    recipeName: string
    preparation: string
    observations: string
    generatedAt: Date
    costing: RecipeCostResult
}

export interface TechnicalSheetLogos {
    institution?: string
    gastronomy?: string
}

// PERSISTENCIA_FICHAS_V5
export interface RecipeDetails {
    recipeId: string
    preparation: string
    observations: string
    updatedAt: string | null
}

export type RecipeDetailsInput = Pick<RecipeDetails, 'recipeId' | 'preparation' | 'observations'>
