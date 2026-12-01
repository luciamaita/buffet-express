const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

const comprobantesDir = path.join(__dirname, '..', 'data', 'comprobantes');
if (!fs.existsSync(comprobantesDir)) {
  fs.mkdirSync(comprobantesDir, { recursive: true });
}

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/comprobantes', express.static(comprobantesDir));

function guardarImagenComprobante(base64Data, codigoPedido) {
  if (!base64Data || typeof base64Data !== 'string') return '';
  const match = base64Data.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return '';

  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  const nombreArchivo = `${codigoPedido}-${Date.now()}.${ext}`;
  const rutaCompleta = path.join(comprobantesDir, nombreArchivo);
  fs.writeFileSync(rutaCompleta, buffer);
  return `/comprobantes/${nombreArchivo}`;
}

function borrarArchivoComprobante(rutaComprobante) {
  if (!rutaComprobante || typeof rutaComprobante !== 'string') return;
  const nombreArchivo = path.basename(rutaComprobante);
  if (!nombreArchivo) return;
  const rutaFisica = path.join(comprobantesDir, nombreArchivo);
  if (fs.existsSync(rutaFisica)) {
    try {
      fs.unlinkSync(rutaFisica);
    } catch {}
  }
}

function obtenerAliasBuffet() {
  const row = db.prepare("SELECT valor FROM configuracion WHERE clave = 'alias_buffet'").get();
  return row && row.valor ? String(row.valor).trim() : 'buffet.express';
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, mensaje: 'Servidor Buffet Express funcionando' });
});

app.get('/api/config/alias', (req, res) => {
  res.json({ ok: true, alias: obtenerAliasBuffet() });
});

app.put('/api/admin/config/alias', (req, res) => {
  const nuevoAlias = String(req.body?.alias || '').trim();
  if (!nuevoAlias) {
    return res.status(400).json({ ok: false, mensaje: 'El alias no puede estar vacío' });
  }
  db.prepare(`
    INSERT INTO configuracion (clave, valor) VALUES ('alias_buffet', ?)
    ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor
  `).run(nuevoAlias);
  res.json({ ok: true, alias: nuevoAlias, mensaje: 'Alias actualizado' });
});

app.get('/api/productos', (req, res) => {
  const productos = db.prepare('SELECT * FROM productos WHERE disponible = 1 ORDER BY id ASC').all();
  res.json(productos);
});

app.get('/api/admin/productos', (req, res) => {
  const productos = db.prepare('SELECT * FROM productos ORDER BY id ASC').all();
  res.json(productos);
});

app.post('/api/admin/productos', (req, res) => {
  const { nombre, descripcion, precio, stock } = req.body;
  if (!nombre || precio === undefined) {
    return res.status(400).json({ ok: false, mensaje: 'Nombre y precio son obligatorios' });
  }
  const info = db.prepare(`
    INSERT INTO productos (nombre, descripcion, precio, stock, disponible)
    VALUES (?, ?, ?, ?, 1)
  `).run(
    String(nombre).trim(),
    String(descripcion || '').trim(),
    Number(precio),
    Number(stock ?? 0)
  );
  res.json({ ok: true, id: info.lastInsertRowid, mensaje: 'Producto creado' });
});

app.patch('/api/admin/productos/:id', (req, res) => {
  const id = Number(req.params.id);
  const { precio, stock, disponible } = req.body;
  const actual = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
  if (!actual) return res.status(404).json({ ok: false, mensaje: 'Producto no encontrado' });

  const nuevoPrecio = precio !== undefined ? Number(precio) : actual.precio;
  const nuevoStock = stock !== undefined ? Number(stock) : actual.stock;
  const nuevaDisp = disponible !== undefined ? (disponible ? 1 : 0) : actual.disponible;

  db.prepare('UPDATE productos SET precio = ?, stock = ?, disponible = ? WHERE id = ?')
    .run(nuevoPrecio, nuevoStock, nuevaDisp, id);
  res.json({ ok: true, mensaje: 'Producto actualizado' });
});

app.delete('/api/admin/productos/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM productos WHERE id = ?').run(id);
  res.json({ ok: true, mensaje: 'Producto eliminado' });
});

app.get('/api/recreos', (req, res) => {
  const recreos = db.prepare('SELECT * FROM recreos WHERE activo = 1 ORDER BY id ASC').all();
  res.json(recreos);
});

app.get('/api/admin/recreos', (req, res) => {
  const recreos = db.prepare('SELECT * FROM recreos ORDER BY id ASC').all();
  res.json(recreos);
});

app.post('/api/admin/recreos', (req, res) => {
  const { nombre, hora_inicio, minutos_corte } = req.body;
  if (!nombre || !hora_inicio) {
    return res.status(400).json({ ok: false, mensaje: 'Nombre y hora son obligatorios' });
  }
  const info = db.prepare(`
    INSERT INTO recreos (nombre, hora_inicio, minutos_corte, activo)
    VALUES (?, ?, ?, 1)
  `).run(String(nombre).trim(), String(hora_inicio).trim(), Number(minutos_corte || 5));
  res.json({ ok: true, id: info.lastInsertRowid, mensaje: 'Recreo creado' });
});

app.patch('/api/admin/recreos/:id', (req, res) => {
  const id = Number(req.params.id);
  const { hora_inicio, minutos_corte, activo } = req.body;
  const actual = db.prepare('SELECT * FROM recreos WHERE id = ?').get(id);
  if (!actual) return res.status(404).json({ ok: false, mensaje: 'Recreo no encontrado' });

  const nuevaHora = hora_inicio !== undefined ? hora_inicio : actual.hora_inicio;
  const nuevoCorte = minutos_corte !== undefined ? Number(minutos_corte) : actual.minutos_corte;
  const nuevoActivo = activo !== undefined ? (activo ? 1 : 0) : actual.activo;

  db.prepare('UPDATE recreos SET hora_inicio = ?, minutos_corte = ?, activo = ? WHERE id = ?')
    .run(nuevaHora, nuevoCorte, nuevoActivo, id);
  res.json({ ok: true, mensaje: 'Recreo actualizado' });
});

app.delete('/api/admin/recreos/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM recreos WHERE id = ?').run(id);
  res.json({ ok: true, mensaje: 'Recreo eliminado' });
});

app.get('/api/pedidos/mis-pedidos', (req, res) => {
  const { dni, gmail } = req.query;
  if (!dni && !gmail) {
    return res.status(400).json({ ok: false, mensaje: 'Se requiere DNI o Gmail' });
  }

  const pedidos = db.prepare(`
    SELECT p.*, r.nombre AS recreo_nombre, r.hora_inicio
    FROM pedidos p
    LEFT JOIN recreos r ON r.id = p.recreo_id
    WHERE p.dni = ? OR p.gmail = ?
    ORDER BY p.id DESC
  `).all(String(dni || '').trim(), String(gmail || '').trim());

  const itemsStmt = db.prepare('SELECT * FROM pedido_items WHERE pedido_id = ?');
  const resultado = pedidos.map(p => ({
    ...p,
    items: itemsStmt.all(p.id)
  }));

  res.json(resultado);
});

app.get('/api/admin/pedidos', (req, res) => {
  const pedidos = db.prepare(`
    SELECT p.*, r.nombre AS recreo_nombre, r.hora_inicio
    FROM pedidos p
    LEFT JOIN recreos r ON r.id = p.recreo_id
    ORDER BY p.id DESC
  `).all();

  const itemsStmt = db.prepare('SELECT * FROM pedido_items WHERE pedido_id = ?');
  const resultado = pedidos.map(p => ({
    ...p,
    items: itemsStmt.all(p.id)
  }));

  res.json(resultado);
});

app.post('/api/pedidos', (req, res) => {
  try {
    const {
      alumno_nombre,
      curso,
      dni,
      gmail,
      recreo_id,
      metodo_pago,
      comprobante,
      pago_confirmado_ocr,
      verificacion_pago,
      items
    } = req.body;

    if (!alumno_nombre || !curso || !dni || !gmail || !recreo_id || !metodo_pago || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ ok: false, mensaje: 'Faltan datos del alumno o del pedido' });
    }

    if (metodo_pago === 'transferencia' && (!comprobante || !String(comprobante).trim())) {
      return res.status(400).json({ ok: false, mensaje: 'Debés adjuntar el comprobante de transferencia' });
    }

    const recreo = db.prepare('SELECT * FROM recreos WHERE id = ? AND activo = 1').get(Number(recreo_id));
    if (!recreo) {
      return res.status(400).json({ ok: false, mensaje: 'El recreo seleccionado no está disponible' });
    }

    const buscarProd = db.prepare('SELECT * FROM productos WHERE id = ? AND disponible = 1');
    const descontarStock = db.prepare('UPDATE productos SET stock = stock - ? WHERE id = ?');

    let total = 0;
    const itemsValidados = [];

    for (const it of items) {
      const cant = Number(it.cantidad);
      if (!it.id || !Number.isInteger(cant) || cant <= 0) {
        return res.status(400).json({ ok: false, mensaje: 'Cantidad inválida en el carrito' });
      }
      const prod = buscarProd.get(Number(it.id));
      if (!prod) {
        return res.status(400).json({ ok: false, mensaje: `Producto no disponible: ${it.nombre || it.id}` });
      }
      if (prod.stock !== null && prod.stock !== undefined && cant > prod.stock) {
        return res.status(400).json({
          ok: false,
          mensaje: `Sin stock suficiente para "${prod.nombre}" (disponibles: ${prod.stock})`
        });
      }
      total += prod.precio * cant;
      itemsValidados.push({
        id: prod.id,
        nombre: prod.nombre,
        precio: prod.precio,
        cantidad: cant
      });
    }

    const codigo = 'PED-' + Math.floor(1000 + Math.random() * 9000);
    const rutaComprobante = metodo_pago === 'transferencia'
      ? guardarImagenComprobante(comprobante, codigo)
      : '';

    if (metodo_pago === 'transferencia' && !rutaComprobante) {
      return res.status(400).json({ ok: false, mensaje: 'Formato de imagen de comprobante no válido' });
    }

    const pagoConfirmadoInicial = metodo_pago === 'transferencia'
      ? (pago_confirmado_ocr ? 1 : 0)
      : 0;

    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO pedidos (
          codigo, alumno_nombre, curso, dni, gmail, recreo_id,
          metodo_pago, comprobante, verificacion_pago, total, estado, pago_confirmado
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)
      `).run(
        codigo,
        String(alumno_nombre).trim(),
        String(curso).trim(),
        String(dni).trim(),
        String(gmail).trim(),
        Number(recreo_id),
        metodo_pago,
        rutaComprobante,
        metodo_pago === 'transferencia' ? String(verificacion_pago || '').trim() : '',
        total,
        pagoConfirmadoInicial
      );

      const pedidoId = info.lastInsertRowid;
      const insertItem = db.prepare(`
        INSERT INTO pedido_items (pedido_id, producto_id, nombre, precio, cantidad)
        VALUES (?, ?, ?, ?, ?)
      `);

      for (const it of itemsValidados) {
        insertItem.run(pedidoId, it.id, it.nombre, it.precio, it.cantidad);
        descontarStock.run(it.cantidad, it.id);
      }

      return pedidoId;
    });

    const pedidoId = tx();
    res.json({
      ok: true,
      id: pedidoId,
      codigo,
      total,
      comprobante: rutaComprobante,
      pago_confirmado: pagoConfirmadoInicial,
      mensaje: 'Pedido registrado'
    });
  } catch (err) {
    console.error('Error en POST /api/pedidos:', err);
    res.status(500).json({ ok: false, mensaje: err.message || 'Error interno al guardar el pedido' });
  }
});

app.patch('/api/admin/pedidos/:id', (req, res) => {
  const id = Number(req.params.id);
  const { estado, pago_confirmado } = req.body;
  const actual = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
  if (!actual) return res.status(404).json({ ok: false, mensaje: 'Pedido no encontrado' });

  const nuevoEstado = estado !== undefined ? estado : actual.estado;
  const nuevoPago = pago_confirmado !== undefined ? (pago_confirmado ? 1 : 0) : actual.pago_confirmado;

  db.prepare('UPDATE pedidos SET estado = ?, pago_confirmado = ? WHERE id = ?')
    .run(nuevoEstado, nuevoPago, id);
  res.json({ ok: true, mensaje: 'Pedido actualizado' });
});

app.delete('/api/admin/pedidos/:id', (req, res) => {
  const id = Number(req.params.id);
  const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
  if (!pedido) {
    return res.status(404).json({ ok: false, mensaje: 'Pedido no encontrado' });
  }
  if (pedido.estado !== 'entregado') {
    return res.status(400).json({ ok: false, mensaje: 'Solo se pueden borrar pedidos ya entregados' });
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM pedido_items WHERE pedido_id = ?').run(id);
    db.prepare('DELETE FROM pedidos WHERE id = ?').run(id);
  });
  tx();
  borrarArchivoComprobante(pedido.comprobante);

  res.json({ ok: true, mensaje: 'Pedido entregado eliminado' });
});

app.delete('/api/admin/pedidos-entregados', (req, res) => {
  const entregados = db.prepare("SELECT * FROM pedidos WHERE estado = 'entregado'").all();
  if (!entregados.length) {
    return res.json({ ok: true, borrados: 0, mensaje: 'No hay pedidos entregados para borrar' });
  }

  const deleteItems = db.prepare('DELETE FROM pedido_items WHERE pedido_id = ?');
  const deletePedido = db.prepare('DELETE FROM pedidos WHERE id = ?');

  const tx = db.transaction(() => {
    for (const p of entregados) {
      deleteItems.run(p.id);
      deletePedido.run(p.id);
    }
  });
  tx();

  for (const p of entregados) {
    borrarArchivoComprobante(p.comprobante);
  }

  res.json({ ok: true, borrados: entregados.length, mensaje: 'Pedidos entregados eliminados' });
});

app.listen(PORT, () => {
  console.log(`Buffet Express corriendo en http://localhost:${PORT}`);
});