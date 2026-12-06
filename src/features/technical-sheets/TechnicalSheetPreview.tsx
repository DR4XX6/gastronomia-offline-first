import type { TechnicalSheet } from '../../domain/technicalSheet'
import { formatMXN } from '../../domain/costing'

interface Props {
    sheet: TechnicalSheet
}

const numberFormat = new Intl.NumberFormat('es-MX', {
    maximumFractionDigits: 3,
})

export default function TechnicalSheetPreview({ sheet }: Props) {
    const cost = sheet.costing

    const summary = [
        {
    label: 'Porciones base',
    value: cost.baseServings,
        },
        {
    label: 'Porciones finales',
    value: cost.desiredServings,
        },
        {
    label: 'Costo total',
    value: formatMXN(cost.totalCost),
        },
        {
    label: 'Costo por porción',
    value: formatMXN(cost.costPerServing),
        },
    ]

return (
    <article className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="h-2 bg-[#173D32]" />

        <div className="p-5 sm:p-8">
            <header className="border-b-2 border-[#B49A63] pb-6 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-[#173D32]">
                Instituto Tecnológico Superior de Teposcolula
            </p>

            <p className="mt-2 text-sm text-slate-600">
                Licenciatura en Gastronomía
            </p>
            </header>

            <p className="mt-6 text-xs font-bold uppercase tracking-widest text-[#927849]">
            Ficha técnica gastronómica
            </p>

            <h3 className="mt-2 break-words font-serif text-3xl font-bold text-[#173D32]">
            {sheet.recipeName}
            </h3>

            <p className="mt-2 text-xs text-slate-500">
            Formato académico provisional
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {summary.map(item => (
                <div
                key={item.label}
                className="rounded-lg bg-[#EDF3EF] p-4"
                >
                <p className="text-xs font-medium uppercase text-slate-600">
                    {item.label}
                </p>

                <p className="mt-2 break-words text-xl font-bold text-[#173D32]">
                    {item.value}
                </p>
                </div>
            ))}
            </div>

            <h4 className="mt-8 text-sm font-bold tracking-wide text-[#173D32]">
            01 / INGREDIENTES Y COSTEO
            </h4>

            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-[#173D32] text-white">
                <tr>
                    <th className="p-3 text-left">Ingrediente</th>
                    <th className="p-3 text-right">Neto</th>
                    <th className="p-3 text-right">Merma</th>
                    <th className="p-3 text-right">Bruto</th>
                    <th className="p-3 text-right">Costo</th>
                </tr>
                </thead>

                <tbody>
                {cost.ingredients.map(line => (
                    <tr
                    key={line.ingredientId}
                    className="border-b border-slate-100 even:bg-[#EDF3EF]"
                    >
                    <td className="p-3 font-medium">
                        {line.name}
                    </td>

                    <td className="p-3 text-right">
                        {numberFormat.format(line.scaledNetQuantity)}
                        {' '}{line.recipeUnit}
                    </td>

                    <td className="p-3 text-right">
                        {numberFormat.format(line.wastePercent)}%
                    </td>

                    <td className="p-3 text-right">
                        {numberFormat.format(line.grossQuantity)}
                        {' '}{line.recipeUnit}
                    </td>

                    <td className="p-3 text-right">
                        {formatMXN(line.ingredientCost)}
                    </td>
                    </tr>
                ))}
                </tbody>

                <tfoot className="bg-[#EDF3EF] font-bold text-[#173D32]">
                <tr>
                    <td colSpan={4} className="p-3">
                    Costo total estimado
                    </td>

                    <td className="p-3 text-right">
                    {formatMXN(cost.totalCost)}
                    </td>
                </tr>
                </tfoot>
            </table>
            </div>

            <h4 className="mt-8 text-sm font-bold text-[#173D32]">
            02 / PROCEDIMIENTO DE PREPARACIÓN
            </h4>

            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
            {sheet.preparation.trim() ||
                'Procedimiento pendiente de registrar.'}
            </p>

            <h4 className="mt-8 text-sm font-bold text-[#173D32]">
            03 / OBSERVACIONES
            </h4>

            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
            {sheet.observations.trim() ||
                'Sin observaciones registradas.'}
            </p>

            <footer className="mt-8 border-t border-[#B49A63] pt-4 text-xs text-slate-500">
            <p className="font-semibold">
                GESTOR GASTRONÓMICO / OFFLINE-FIRST
            </p>

            <p className="mt-1">
                Costos estimados en MXN. Sin gastos indirectos.
            </p>

            <p>
                Fórmulas y formato sujetos a validación académica.
            </p>
            </footer>
        </div>
        </article>
    )
}
