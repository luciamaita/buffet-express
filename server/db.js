const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'buffet.db'));
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    descripcion TEXT DEFAULT '',
    precio REAL NOT NULL,
    categoria TEXT DEFAULT 'General',
    foto TEXT DEFAULT '',
    stock INTEGER NOT NULL DEFAULT 10,
    disponible INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS recreos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    hora_inicio TEXT NOT NULL,
    minutos_corte INTEGER NOT NULL DEFAULT 10,
    activo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS empleados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    nombre TEXT NOT NULL,
    es_admin INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL,
    alumno_nombre TEXT NOT NULL,
    curso TEXT NOT NULL,
    dni TEXT DEFAULT '',
    gmail TEXT DEFAULT '',
    recreo_id INTEGER,
    metodo_pago TEXT NOT NULL,
    comprobante TEXT DEFAULT '',
    verificacion_pago TEXT DEFAULT '',
    total INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'pendiente',
    pago_confirmado INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS pedido_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL,
    producto_id INTEGER,
    nombre TEXT NOT NULL,
    precio INTEGER NOT NULL,
    cantidad INTEGER NOT NULL
  );
`);

function asegurarColumnas(tabla, columnasDefs) {
  const existentes = db.prepare(`PRAGMA table_info(${tabla})`).all().map(c => c.name);
  for (const [col, def] of Object.entries(columnasDefs)) {
    if (!existentes.includes(col)) {
      db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${col} ${def}`);
    }
  }
}

asegurarColumnas('productos', {
  stock: 'INTEGER NOT NULL DEFAULT 10',
  disponible: 'INTEGER NOT NULL DEFAULT 1'
});

asegurarColumnas('pedidos', {
  dni: "TEXT DEFAULT ''",
  gmail: "TEXT DEFAULT ''",
  comprobante: "TEXT DEFAULT ''",
  verificacion_pago: "TEXT DEFAULT ''",
  total: 'INTEGER NOT NULL DEFAULT 0',
  estado: "TEXT NOT NULL DEFAULT 'pendiente'",
  pago_confirmado: 'INTEGER NOT NULL DEFAULT 0'
});

db.prepare(`
  INSERT OR IGNORE INTO configuracion (clave, valor)
  VALUES ('alias_buffet', 'buffet.express')
`).run();

const cantidadRecreos = db.prepare('SELECT COUNT(*) AS total FROM recreos').get().total;
if (cantidadRecreos === 0) {
  const insertRecreo = db.prepare('INSERT INTO recreos (nombre, hora_inicio, minutos_corte, activo) VALUES (?, ?, ?, 1)');
  insertRecreo.run('1° Recreo Mañana', '09:15', 5);
  insertRecreo.run('2° Recreo Mañana', '10:45', 5);
  insertRecreo.run('1° Recreo Tarde', '14:30', 5);
  insertRecreo.run('2° Recreo Tarde', '16:00', 5);
}

module.exports = db;