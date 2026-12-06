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
