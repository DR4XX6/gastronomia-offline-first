// Restauración lógica: nunca ejecuta SQL procedente del archivo importado.
export const MAX_BACKUP_BYTES = 16 * 1024 * 1024
export interface RestoreSummary {
    schema: 4 | 5
    ingredients: number
    recipes: number
    details: number
}
type Value = string | number | null
export interface RestoreReader {
    rows: (sql: string, bind?: Value[]) => Record<string, unknown>[]
}
export interface RestoreWriter extends RestoreReader {
    run: (sql: string, bind?: Value[]) => void
}
const tables = [
    ['ingredients', 'id', 'name'],
    ['recipes', 'id', 'name'],
    ['recipe_ingredients', 'id', 'recipe_id', 'ingredient_id'],
    ['ingredient_prices', 'ingredient_id', 'purchase_quantity', 'purchase_unit', 'purchase_price', 'waste_percent'],
    ['recipe_servings', 'recipe_id', 'servings'],
    ['recipe_line_quantities', 'association_id', 'net_quantity', 'recipe_unit', 'waste_percent'],
    ['recipe_details', 'recipe_id', 'preparation', 'observations', 'updated_at'],
] as const
export function checkBackupBytes(bytes: Uint8Array) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 100 || bytes.length > MAX_BACKUP_BYTES ||
        new TextDecoder().decode(bytes.slice(0, 16)) !== 'SQLite format 3\u0000') {
        throw new Error('Archivo SQLite inválido o superior a 16 MiB.')
    }
    if (bytes[18] !== 1 || bytes[19] !== 1) throw new Error('El archivo debe ser un respaldo completo sin WAL.')
}
export function readBackup(source: RestoreReader) {
    const schemaRows = source.rows("SELECT name, type FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'")
    const requireTable = (name: string) => {
        if (!schemaRows.some(row => row.name === name && row.type === 'table')) throw new Error('Falta la tabla ' + name)
        // PRAGMA table_list distingue tablas ordinarias de las virtuales y shadow.
        if (!source.rows('PRAGMA table_list').some(row => row.name === name && row.type === 'table' && row.schema === 'main')) throw new Error('Tabla no admitida: ' + name)
    }
    requireTable('_app_meta')
    const version = source.rows("SELECT value FROM _app_meta WHERE key = 'schema_version'")[0]?.value
    if (version !== '4' && version !== '5') throw new Error('Solo se admiten respaldos del esquema 4 o 5.')
    const schema = version === '4' ? 4 : 5
    const allowed = new Set<string>(['_app_meta', ...tables.slice(0, schema === 4 ? 6 : 7).map(t => t[0])])
    if (schemaRows.some(row => row.type !== 'index' && (row.type !== 'table' || !allowed.has(String(row.name))))) throw new Error('El archivo contiene objetos ajenos al Gestor Gastronómico.')
    for (const name of allowed) requireTable(name)
    const integrity = source.rows('PRAGMA integrity_check')
    if (integrity.length !== 1 || Object.values(integrity[0])[0] !== 'ok') throw new Error('El respaldo no supera la verificación de integridad.')
    if (source.rows('PRAGMA foreign_key_check').length) throw new Error('El respaldo contiene relaciones inválidas.')
    const data = tables.map(([name, ...columns]) => {
        if (schema === 4 && name === 'recipe_details') return []
        const fields = source.rows('PRAGMA table_info(' + name + ')').map(row => row.name)
        if (fields.length !== columns.length || columns.some(c => !fields.includes(c))) throw new Error('Columnas incompatibles: ' + name)
        return source.rows('SELECT ' + columns.join(',') + ' FROM ' + name).map(row => columns.map(column => {
            const value = row[column]
            const numeric = ['purchase_quantity', 'purchase_price', 'waste_percent', 'servings', 'net_quantity'].includes(column)
            if (numeric) {
                if (value === null && name === 'recipe_line_quantities' && column === 'waste_percent') return null
                if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
                    (['purchase_quantity','net_quantity','servings'].includes(column) && value <= 0) ||
                    (column === 'servings' && !Number.isInteger(value)) || (column === 'waste_percent' && value >= 100)) throw new Error('Valor numérico inválido en ' + name)
                return value
            }
            if (typeof value !== 'string' || (column !== 'preparation' && column !== 'observations' && !value.trim()) ||
                (column === 'preparation' && value.length > 20000) || (column === 'observations' && value.length > 10000) ||
                ((column === 'purchase_unit' || column === 'recipe_unit') && !['g','kg','ml','l','pieza'].includes(value))) throw new Error('Texto o unidad inválidos en ' + name)
            return value
        }))
    })
    const pairs = data[2].map(row => JSON.stringify([row[1], row[2]]))
    if (new Set(pairs).size !== pairs.length) throw new Error('Existen asociaciones duplicadas.')
    const summary: RestoreSummary = { schema, ingredients: data[0].length, recipes: data[1].length, details: data[6].length }
    return { data, summary }
}
export function replaceBackupData(target: RestoreWriter, data: Value[][][]) {
    target.run('BEGIN IMMEDIATE')
    try {
        for (const [name] of [...tables].reverse()) target.run('DELETE FROM ' + name)
        tables.forEach(([name, ...columns], index) => {
            const sql = 'INSERT INTO ' + name + ' (' + columns.join(',') + ') VALUES (' + columns.map(() => '?').join(',') + ')'
            for (const row of data[index]) target.run(sql, row)
        })
        if (target.rows('PRAGMA foreign_key_check').length) throw new Error('Las relaciones restauradas no son válidas.')
        const integrity = target.rows('PRAGMA integrity_check')
        if (integrity.length !== 1 || Object.values(integrity[0])[0] !== 'ok') throw new Error('La base restaurada no supera la verificación de integridad.')
        target.run('COMMIT')
    } catch (error) {
        target.run('ROLLBACK')
        throw error
    }
}
