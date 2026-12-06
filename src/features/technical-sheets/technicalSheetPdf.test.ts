import { describe, expect, it } from 'vitest'
import { calculateRecipeCost } from '../../domain/costing'
import type { TechnicalSheet } from '../../domain/technicalSheet'
import { generateTechnicalSheetPdf } from './generateTechnicalSheetPdf'

function createSheet(): TechnicalSheet {
    const costing = calculateRecipeCost(
        [
        {
            ingredientId: 'ingredient-1',
            name: 'Jitomate',
            netQuantity: 500,
            recipeUnit: 'g',
            wastePercent: 20,
            purchasePrice: 40,
            purchaseQuantity: 1,
            purchaseUnit: 'kg',
        },
        ],
        4,
        4
    )

    return {
        recipeId: 'recipe-1',
        recipeName: 'Salsa de jitomate',
        preparation: 'Lavar, cocinar y procesar.',
        observations: 'Receta de prueba.',
        generatedAt: new Date('2026-12-06T12:00:00'),
        costing,
    }
    }

    describe('Generador de fichas técnicas PDF', () => {
    it('genera un documento PDF válido en memoria', () => {
        const doc = generateTechnicalSheetPdf(createSheet())
        const output = doc.output('arraybuffer')

        const signature = new TextDecoder().decode(
        new Uint8Array(output).slice(0, 5)
        )

        expect(signature).toBe('%PDF-')
        expect(output.byteLength).toBeGreaterThan(1000)
    })

    it('genera documentos en tamaño carta', () => {
        const doc = generateTechnicalSheetPdf(createSheet())

        expect(doc.internal.pageSize.getWidth())
        .toBeCloseTo(215.9, 1)

        expect(doc.internal.pageSize.getHeight())
        .toBeCloseTo(279.4, 1)
    })

    it('conserva los resultados del motor de costeo', () => {
        const sheet = createSheet()

        generateTechnicalSheetPdf(sheet)

        expect(sheet.costing.totalCost).toBeCloseTo(25)
        expect(sheet.costing.costPerServing).toBeCloseTo(6.25)
        expect(sheet.costing.ingredients[0].grossQuantity)
        .toBeCloseTo(625)
    })

    it('admite fichas sin procedimiento ni observaciones', () => {
        const sheet = createSheet()

        sheet.preparation = ''
        sheet.observations = ''

        expect(() => generateTechnicalSheetPdf(sheet))
        .not.toThrow()
    })

    it('genera páginas adicionales para recetas extensas', () => {
        const sheet = createSheet()
        const ingredient = sheet.costing.ingredients[0]

        sheet.costing.ingredients = Array.from(
        { length: 70 },
        (_, index) => ({
            ...ingredient,
            ingredientId: `ingredient-${index}`,
            name: `Ingrediente ${index + 1}`,
        })
        )

        sheet.costing.totalCost = ingredient.ingredientCost * 70
        sheet.costing.costPerServing =
        sheet.costing.totalCost / sheet.costing.desiredServings

        const doc = generateTechnicalSheetPdf(sheet)

        expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    })
})
