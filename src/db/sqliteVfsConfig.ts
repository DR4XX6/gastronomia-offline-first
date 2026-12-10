// SQLite 3.53+: evitar VFS auxiliares no utilizados por el Gestor Gastronómico.
// Este módulo debe evaluarse antes de importar @sqlite.org/sqlite-wasm.
// No desactivar opfs-sahpool: es el VFS persistente de nuestra aplicación.
Object.assign(globalThis, {
    sqlite3ApiConfig: {
        disable: {
            vfs: {
                opfs: true,
                'opfs-wl': true,
            },
        },
    },
})

export {}
