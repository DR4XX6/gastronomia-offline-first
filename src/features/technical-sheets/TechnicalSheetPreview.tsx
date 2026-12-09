import type { TechnicalSheet } from '../../domain/technicalSheet'
import { formatMXN } from '../../domain/costing'

interface Props {
    sheet: TechnicalSheet
}

const numberFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 })

export default function TechnicalSheetPreview({ sheet }: Props) {
    const cost = sheet.costing
    const date = new Intl.DateTimeFormat('es-MX', {
        day: '2-digit', month: '2-digit', year: 'numeric',
    }).format(sheet.generatedAt)
    const summary = [
        { label: 'Porciones base', value: cost.baseServings },
        { label: 'Porciones finales', value: cost.desiredServings },
        { label: 'Costo total', value: formatMXN(cost.totalCost) },
        { label: 'Costo por porción', value: formatMXN(cost.costPerServing) },
    ]
    const sectionTitle = 'mt-7 border-b border-[#C8A96B] pb-2 font-serif text-xl font-bold text-[#4A1421]'

    return (
        <article className="mt-6 overflow-hidden rounded-xl border border-[#D9D4CC] bg-white shadow-sm" style={{ backgroundColor: '#fff', color: '#2C2525' }}>
            <div className="p-5 sm:p-8">
                <header className="border-b border-[#C8A96B] pb-5 text-center">
                    <p className="font-serif text-lg text-[#4A1421]">Ficha técnica gastronómica</p>
                </header>
                <h3 className="mt-6 break-words text-center font-serif text-3xl font-bold text-[#4A1421]">{sheet.recipeName}</h3>
                <p className="mt-2 text-center text-xs text-slate-600">Formato académico provisional · {date}</p>

                <div className="mt-5 grid grid-cols-2 gap-y-4 border-y border-[#C8A96B] py-4 text-center lg:grid-cols-4">
                    {summary.map(item => (
                        <div key={item.label} className="min-w-0 px-2">
                            <p className="text-xs text-slate-600">{item.label}</p>
                            <p className="mt-1 break-words font-serif text-xl font-bold text-[#4A1421]">{item.value}</p>
                        </div>
                    ))}
                </div>

                <h4 className={sectionTitle}>Ingredientes y costeo</h4>
                <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                        <thead className="bg-[#F8F4EC] text-[#6E2132]">
                            <tr>
                                <th scope="col" className="p-3 text-left">Ingrediente</th>
                                <th scope="col" className="p-3 text-right">Cantidad neta</th>
                                <th scope="col" className="p-3 text-right">Merma</th>
                                <th scope="col" className="p-3 text-right">Cantidad bruta</th>
                                <th scope="col" className="p-3 text-right">Costo MXN</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cost.ingredients.map(line => (
                                <tr key={line.ingredientId} className="border-b border-[#D9D4CC]">
                                    <td className="p-3 font-medium">{line.name}</td>
                                    <td className="p-3 text-right">{numberFormat.format(line.scaledNetQuantity)} {line.recipeUnit}</td>
                                    <td className="p-3 text-right">{numberFormat.format(line.wastePercent)}%</td>
                                    <td className="p-3 text-right">{numberFormat.format(line.grossQuantity)} {line.recipeUnit}</td>
                                    <td className="p-3 text-right">{formatMXN(line.ingredientCost)}</td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="border-t border-[#C8A96B] bg-[#F8F4EC] font-bold text-[#4A1421]">
                            <tr>
                                <td colSpan={4} className="p-3">Costo total estimado</td>
                                <td className="p-3 text-right">{formatMXN(cost.totalCost)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
                <p className="mt-2 text-xs text-slate-600">Costos directos estimados en MXN, sin gastos indirectos. Cantidades redondeadas para presentación.</p>

                <h4 className={sectionTitle}>Procedimiento de preparación</h4>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {sheet.preparation.trim() || 'Sin procedimiento registrado.'}
                </p>
                <h4 className={sectionTitle}>Observaciones</h4>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {sheet.observations.trim() || 'Sin observaciones registradas.'}
                </p>
                <footer className="mt-8 border-t border-[#C8A96B] pt-3 text-center">
                    <p className="font-serif text-sm font-bold text-[#4A1421]">Instituto Tecnológico Superior de Teposcolula</p>
                    <p className="mt-1 text-xs text-slate-600">Licenciatura en Gastronomía</p>
                </footer>
            </div>
        </article>
    )
}
