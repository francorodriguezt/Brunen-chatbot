/**
 * Núcleo de la restauración desde el respaldo (D66): lee el CSV de RESPALDO_PEDIDOS (descargado desde Google Sheets) o
 * el Excel que baja el panel, se queda con la versión más nueva de cada pedido y arma el SQL para la base.
 *
 * El SQL no pisa un pedido que en la base ya está más nuevo que en el respaldo: si la base sigue viva, solo completa
 * lo que falta. Sin paquetes externos: solo Node 22.18 o más y los archivos del proyecto.
 */

import { claveDeDireccion } from '../../src/identidad.ts';

const ESTADOS = new Set(['Pendiente_Confirmacion', 'Fuera_de_zona', 'Confirmado', 'En_Ruta', 'Entregado', 'Cancelado']);
const ID = /^[PHF]\d{6}-[0-9A-Z]{5}$/;

/** Columna del respaldo -> columna de la base, y cómo se convierte. */
const COLUMNAS = [
  ['ID_Pedido', 'id', 'texto'],
  ['Creado_Unix', 'creado_en', 'entero'],
  ['Telefono', 'telefono', 'texto'],
  ['Nombre', 'nombre', 'texto'],
  ['Comuna', 'comuna', 'texto'],
  ['Direccion', 'direccion', 'texto'],
  ['Fecha_Entrega', 'fecha_entrega', 'texto'],
  ['Fecha_Confirmada', 'fecha_confirmada', 'textoONulo'],
  ['Estado', 'estado', 'texto'],
  ['Lineas_JSON', 'lineas', 'texto'],
  ['Total', 'total', 'enteroONulo'],
  ['Notas_Repartidor', 'notas_repartidor', 'texto'],
  ['Envases_A_Retirar', 'envases_a_retirar', 'entero'],
  ['Observaciones', 'observaciones', 'texto'],
  ['Confirmado_Por', 'confirmado_por', 'textoONulo'],
  ['Actualizado_Unix', 'actualizado_en', 'entero'],
  ['Forma_Pago', 'forma_pago', 'texto'],
  ['Estado_Pago', 'estado_pago', 'texto'],
  ['Documento', 'documento', 'texto'],
  ['Numero_Documento', 'numero_documento', 'texto'],
  ['Tipo_Cliente', 'tipo_cliente', 'texto'],
  ['Cliente_Id', 'cliente_id', 'enteroONulo'],
  ['Entregado_Unix', 'entregado_en', 'enteroONulo'],
  ['Vacios_Retirados', 'vacios_retirados', 'enteroONulo'],
  ['Cobrado_En_Entrega', 'cobrado_en_entrega', 'enteroONulo'],
  ['No_Entregado_Unix', 'no_entregado_en', 'enteroONulo'],
  ['No_Entregado_Motivo', 'no_entregado_motivo', 'texto'],
];

/** Lee un CSV con comillas. Detecta si va separado por coma (Google Sheets) o por punto y coma (el Excel del panel). */
export function leerCsv(contenido) {
  const texto = contenido.replace(/^﻿/, '');
  const primera = texto.slice(0, texto.indexOf('\n') === -1 ? texto.length : texto.indexOf('\n'));
  const separador = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas = [];
  let fila = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') entreComillas = false;
      else celda += c;
    } else if (c === '"' && celda === '') entreComillas = true;
    else if (c === separador) {
      fila.push(celda);
      celda = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(celda);
      if (fila.some((v) => v !== '')) filas.push(fila);
      fila = [];
      celda = '';
    } else celda += c;
  }
  fila.push(celda);
  if (fila.some((v) => v !== '')) filas.push(fila);
  return filas;
}

/** El Excel del panel antepone un apóstrofo a lo que parece fórmula ("'=..."): se le quita al restaurar. */
const sinProteccion = (valor) => (/^'[=+\-@]/.test(valor) ? valor.slice(1) : valor);

/**
 * De las filas del respaldo, la versión más nueva de cada pedido. Devuelve también las filas que no sirven, con el
 * motivo, para revisarlas a mano (sin imprimir datos de clientes).
 */
export function pedidosVigentes(filas) {
  const [encabezado, ...datos] = filas;
  if (!encabezado) return { pedidos: [], descartadas: [] };
  const posicion = new Map(encabezado.map((nombre, i) => [nombre.trim(), i]));
  const faltan = COLUMNAS.map(([columna]) => columna).filter((c) => !posicion.has(c));
  if (faltan.length > 0) throw new Error(`Al archivo le faltan columnas del respaldo: ${faltan.join(', ')}`);

  const vigentes = new Map();
  const descartadas = [];
  datos.forEach((fila, i) => {
    const valor = (columna) => sinProteccion(String(fila[posicion.get(columna)] ?? '').trim());
    const pedido = {};
    for (const [columna, destino, tipo] of COLUMNAS) {
      const v = valor(columna);
      if (tipo === 'texto') pedido[destino] = v;
      else if (tipo === 'textoONulo') pedido[destino] = v === '' ? null : v;
      else {
        const n = v === '' ? null : Number(v);
        if (n !== null && !Number.isInteger(n)) {
          descartadas.push({ fila: i + 2, motivo: `${columna} no es un número entero` });
          return;
        }
        if (tipo === 'entero' && n === null) {
          descartadas.push({ fila: i + 2, motivo: `falta ${columna}` });
          return;
        }
        pedido[destino] = n;
      }
    }
    if (!ID.test(pedido.id)) return void descartadas.push({ fila: i + 2, motivo: 'número de pedido no válido' });
    if (!ESTADOS.has(pedido.estado)) return void descartadas.push({ fila: i + 2, motivo: 'estado no válido' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pedido.fecha_entrega))
      return void descartadas.push({ fila: i + 2, motivo: 'fecha de entrega no válida' });
    try {
      if (!Array.isArray(JSON.parse(pedido.lineas))) throw new Error();
    } catch {
      return void descartadas.push({ fila: i + 2, motivo: 'Lineas_JSON no válido' });
    }
    const previo = vigentes.get(pedido.id);
    // Con la misma versión gana la fila de más abajo: es la que se copió después.
    if (!previo || pedido.actualizado_en >= previo.actualizado_en) vigentes.set(pedido.id, pedido);
  });
  return { pedidos: [...vigentes.values()], descartadas };
}

const literal = (valor) => (valor === null ? 'NULL' : typeof valor === 'number' ? String(valor) : `'${String(valor).replace(/'/g, "''")}'`);

// --- Fichas, pagos y rendiciones (D118): copias completas, una fila por registro ---

const COLUMNAS_CLIENTES = [
  ['Cliente_Id', 'id', 'entero'],
  ['Nombre', 'nombre', 'texto'],
  ['Tipo_Cliente', 'tipo_cliente', 'texto'],
  ['Telefonos', 'telefonos', 'texto'],
  ['Direccion_Vigente', 'direccion', 'texto'],
  ['Comuna', 'comuna', 'texto'],
  ['Notas_Repartidor', 'notas_repartidor', 'texto'],
  ['Notas', 'notas', 'texto'],
  ['Precio_Especial_20L', 'precio_especial_20l', 'enteroONulo'],
  ['Vacios_Pendientes', 'vacios_pendientes', 'entero'],
  ['Bloqueado', 'bloqueado', 'entero'],
  ['Credito', 'credito', 'entero'],
  ['Actualizado_Unix', 'actualizado_en', 'entero'],
  ['Recibe_Desde', 'recibe_desde', 'texto'],
  ['Recibe_Hasta', 'recibe_hasta', 'texto'],
];

const COLUMNAS_PAGOS = [
  ['ID_Pedido', 'pedido_id', 'texto'],
  ['Monto', 'monto', 'entero'],
  ['Forma', 'forma', 'texto'],
  ['Origen', 'origen', 'texto'],
  ['Fecha', 'fecha', 'texto'],
  ['Estado', 'estado', 'texto'],
  ['Nota', 'nota', 'texto'],
  ['Informado_Por', 'informado_por', 'texto'],
  ['Informado_Unix', 'informado_en', 'entero'],
  ['Verificado_Por', 'verificado_por', 'textoONulo'],
  ['Verificado_Unix', 'verificado_en', 'enteroONulo'],
];

const COLUMNAS_RENDICIONES = [
  ['Fecha', 'fecha', 'texto'],
  ['Efectivo_Cobrado', 'efectivo_cobrado', 'entero'],
  ['Bencina', 'bencina', 'entero'],
  ['Entregado', 'entregado', 'entero'],
  ['Nota', 'nota', 'texto'],
  ['Registrado_Por', 'registrado_por', 'texto'],
  ['Registrado_Unix', 'registrado_en', 'entero'],
];

// Pedidos fijos y días sin reparto (D136): copias completas, una fila por registro.
const COLUMNAS_PEDIDOS_FIJOS = [
  ['Fijo_Id', 'id', 'entero'],
  ['Cliente_Id', 'cliente_id', 'entero'],
  ['Telefono', 'telefono', 'texto'],
  ['Lineas_JSON', 'lineas', 'texto'],
  ['Cada_Dias', 'cada_dias', 'entero'],
  ['Proxima_Fecha', 'proxima_fecha', 'texto'],
  ['Activo', 'activo', 'entero'],
  ['Notas', 'notas', 'texto'],
  ['Creado_Unix', 'creado_en', 'entero'],
  ['Actualizado_Unix', 'actualizado_en', 'entero'],
];

const COLUMNAS_DIAS_SIN_REPARTO = [
  ['Fecha', 'fecha', 'texto'],
  ['Motivo', 'motivo', 'texto'],
  ['Creado_Por', 'creado_por', 'texto'],
  ['Creado_Unix', 'creado_en', 'entero'],
];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** De qué hoja del respaldo salió un archivo, por los títulos de sus columnas. */
export function tipoDeRespaldo(encabezado = []) {
  const titulos = new Set(encabezado.map((t) => t.trim()));
  if (titulos.has('ID_Pago')) return 'pagos';
  // Antes que los pedidos: la copia de los fijos también trae Lineas_JSON.
  if (titulos.has('Cada_Dias')) return 'fijos';
  if (titulos.has('Motivo') && titulos.has('Creado_Por')) return 'dias';
  if (titulos.has('Efectivo_Cobrado')) return 'rendiciones';
  if (titulos.has('Lineas_JSON')) return 'pedidos';
  if (titulos.has('Telefonos')) return 'clientes';
  throw new Error('Al archivo le faltan columnas del respaldo: no parece ninguna de sus hojas.');
}

/** Las filas de una copia completa como objetos; las que no sirven se devuelven con el motivo. */
function filasDeCopia(filas, columnas, motivoDe) {
  const [encabezado, ...datos] = filas;
  if (!encabezado) return { filas: [], descartadas: [] };
  const posicion = new Map(encabezado.map((nombre, i) => [nombre.trim(), i]));
  const faltan = columnas.map(([columna]) => columna).filter((c) => !posicion.has(c));
  if (faltan.length > 0) throw new Error(`Al archivo le faltan columnas del respaldo: ${faltan.join(', ')}`);

  const buenas = [];
  const descartadas = [];
  datos.forEach((fila, i) => {
    const registro = {};
    for (const [columna, destino, tipo] of columnas) {
      const v = sinProteccion(String(fila[posicion.get(columna)] ?? '').trim());
      if (tipo === 'texto') registro[destino] = v;
      else if (tipo === 'textoONulo') registro[destino] = v === '' ? null : v;
      else {
        const n = v === '' ? null : Number(v);
        if ((n !== null && !Number.isInteger(n)) || (n === null && tipo === 'entero'))
          return void descartadas.push({ fila: i + 2, motivo: `${columna} no es un número entero` });
        registro[destino] = n;
      }
    }
    const motivo = motivoDe(registro);
    if (motivo) return void descartadas.push({ fila: i + 2, motivo });
    buenas.push(registro);
  });
  return { filas: buenas, descartadas };
}

export const clientesDelRespaldo = (filas) =>
  filasDeCopia(filas, COLUMNAS_CLIENTES, (c) => (c.id > 0 ? null : 'número de cliente no válido'));
export const pagosDelRespaldo = (filas) =>
  filasDeCopia(filas, COLUMNAS_PAGOS, (p) =>
    !ID.test(p.pedido_id)
      ? 'número de pedido no válido'
      : p.monto <= 0
        ? 'monto no válido'
        : !FECHA.test(p.fecha)
          ? 'fecha no válida'
          : null,
  );
/** Las líneas de un pedido fijo: un JSON con al menos una línea de un tamaño conocido y una cantidad entera. */
function lineasValidas(json) {
  try {
    const lineas = JSON.parse(json);
    return (
      Array.isArray(lineas) &&
      lineas.length > 0 &&
      lineas.every((l) => ['20L', '12L', '10L'].includes(l?.tipo) && Number.isInteger(l?.cantidad) && l.cantidad > 0)
    );
  } catch {
    return false;
  }
}

export const pedidosFijosDelRespaldo = (filas) =>
  filasDeCopia(filas, COLUMNAS_PEDIDOS_FIJOS, (f) =>
    f.id <= 0 || f.cliente_id <= 0
      ? 'número no válido'
      : !FECHA.test(f.proxima_fecha)
        ? 'fecha no válida'
        : f.cada_dias < 1
          ? 'cada cuántos días no válido'
          : !lineasValidas(f.lineas)
            ? 'bidones no válidos'
            : null,
  );
export const diasSinRepartoDelRespaldo = (filas) =>
  filasDeCopia(filas, COLUMNAS_DIAS_SIN_REPARTO, (d) => (FECHA.test(d.fecha) ? null : 'fecha no válida'));
export const rendicionesDelRespaldo = (filas) =>
  filasDeCopia(filas, COLUMNAS_RENDICIONES, (r) => (FECHA.test(r.fecha) ? null : 'fecha no válida'));

const lista = (valores) => valores.map(literal).join(', ');

/**
 * El SQL de las fichas y sus condiciones. Los pedidos restaurados apuntan al número de cliente, así que se conserva. Una
 * ficha no se escribe si alguno de sus teléfonos ya es de otra, ni pisa una más nueva o de otra persona.
 */
export function sentenciasDeClientes(fichas) {
  return fichas.flatMap((f) => {
    const telefonos = f.telefonos.split(' ').filter((t) => /^\d{8,15}$/.test(t));
    const campos = [
      'nombre',
      'tipo_cliente',
      'notas',
      'precio_especial_20l',
      'vacios_pendientes',
      'bloqueado',
      'credito',
      'actualizado_en',
      'recibe_desde',
      'recibe_hasta',
    ];
    const esEsta = `EXISTS (SELECT 1 FROM clientes WHERE id = ${f.id} AND nombre = ${literal(f.nombre)} AND actualizado_en = ${f.actualizado_en})`;
    const sentencias = [
      `INSERT INTO clientes (id, creado_en, ${campos.join(', ')}) SELECT ${lista([f.id, f.actualizado_en, ...campos.map((c) => f[c])])}` +
        ` WHERE NOT EXISTS (SELECT 1 FROM telefonos_cliente WHERE telefono IN (${lista(telefonos)}) AND cliente_id != ${f.id})` +
        ` ON CONFLICT(id) DO UPDATE SET ${campos.map((c) => `${c} = excluded.${c}`).join(', ')}` +
        ` WHERE excluded.actualizado_en > clientes.actualizado_en AND EXISTS (SELECT 1 FROM telefonos_cliente t WHERE t.cliente_id = clientes.id AND t.telefono IN (${lista(telefonos)}));`,
      ...telefonos.map(
        (t) =>
          `INSERT INTO telefonos_cliente (telefono, cliente_id, agregado_en) SELECT ${lista([t, f.id, f.actualizado_en])} WHERE ${esEsta} ON CONFLICT(telefono) DO NOTHING;`,
      ),
    ];
    if (f.direccion) {
      sentencias.push(
        'INSERT INTO direcciones_cliente (cliente_id, clave, direccion, comuna, notas_repartidor, usos, primer_uso, ultimo_uso)' +
          ` SELECT ${lista([f.id, claveDeDireccion(f.direccion, f.comuna), f.direccion, f.comuna, f.notas_repartidor, 1, f.actualizado_en, f.actualizado_en])}` +
          ` WHERE ${esEsta} ON CONFLICT(cliente_id, clave) DO NOTHING;`,
      );
    }
    return sentencias;
  });
}

/** El SQL de los pagos (sin repetir los que ya están) y las sumas de sus pedidos. Va después de restaurar los pedidos. */
export function sentenciasDePagos(pagos) {
  const columnas = COLUMNAS_PAGOS.map(([, destino]) => destino);
  const insertar = pagos.map(
    (p) =>
      `INSERT INTO pagos (${columnas.join(', ')}) SELECT ${lista(columnas.map((c) => p[c]))}` +
      ` WHERE NOT EXISTS (SELECT 1 FROM pagos WHERE pedido_id = ${literal(p.pedido_id)} AND informado_en = ${p.informado_en} AND monto = ${p.monto} AND origen = ${literal(p.origen)});`,
  );
  const sumas = [...new Set(pagos.map((p) => p.pedido_id))].map(
    (id) =>
      `UPDATE pedidos SET monto_pagado = (SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE pedido_id = ${literal(id)} AND estado != 'rechazado'),` +
      ` monto_verificado = (SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE pedido_id = ${literal(id)} AND estado = 'verificado') WHERE id = ${literal(id)};`,
  );
  return [...insertar, ...sumas];
}

export function sentenciasDeRendiciones(rendiciones) {
  const columnas = COLUMNAS_RENDICIONES.map(([, destino]) => destino);
  const actualizar = columnas
    .filter((c) => c !== 'fecha')
    .map((c) => `${c} = excluded.${c}`)
    .join(', ');
  return rendiciones.map(
    (r) =>
      `INSERT INTO rendiciones (${columnas.join(', ')}) VALUES (${lista(columnas.map((c) => r[c]))})` +
      ` ON CONFLICT(fecha) DO UPDATE SET ${actualizar} WHERE excluded.registrado_en > rendiciones.registrado_en;`,
  );
}

/**
 * El SQL de los pedidos fijos. Conserva su número: los pedidos que ya creó llevan ese número en su código (F…), así que
 * al volver no repite uno que ya estaba. Va después de las fichas: un fijo sin su ficha, o de un cliente que en la base
 * ya tiene otro, no se escribe; uno más nuevo en la base no se pisa.
 */
export function sentenciasDePedidosFijos(fijos) {
  const columnas = COLUMNAS_PEDIDOS_FIJOS.map(([, destino]) => destino);
  const actualizar = columnas
    .filter((c) => c !== 'id')
    .map((c) => `${c} = excluded.${c}`)
    .join(', ');
  return fijos.map(
    (f) =>
      `INSERT INTO pedidos_fijos (${columnas.join(', ')}) SELECT ${lista(columnas.map((c) => f[c]))}` +
      ` WHERE EXISTS (SELECT 1 FROM clientes WHERE id = ${f.cliente_id}) AND NOT EXISTS (SELECT 1 FROM pedidos_fijos WHERE cliente_id = ${f.cliente_id} AND id != ${f.id})` +
      ` ON CONFLICT(id) DO UPDATE SET ${actualizar} WHERE excluded.actualizado_en > pedidos_fijos.actualizado_en;`,
  );
}

/** El SQL de los días sin reparto. Un día que ya está en la base queda como está. */
export function sentenciasDeDiasSinReparto(dias) {
  const columnas = COLUMNAS_DIAS_SIN_REPARTO.map(([, destino]) => destino);
  return dias.map(
    (d) =>
      `INSERT INTO dias_sin_reparto (${columnas.join(', ')}) VALUES (${lista(columnas.map((c) => d[c]))}) ON CONFLICT(fecha) DO NOTHING;`,
  );
}

/** El SQL que vuelve a poner los pedidos en la base. Un pedido más nuevo en la base no se pisa. */
export function sqlDeRestauracion(pedidos) {
  const columnas = COLUMNAS.map(([, destino]) => destino);
  const actualizar = columnas
    .filter((c) => c !== 'id')
    .map((c) => `${c} = excluded.${c}`)
    .join(', ');
  return pedidos
    .map(
      (p) =>
        `INSERT INTO pedidos (${columnas.join(', ')}) VALUES (${columnas.map((c) => literal(p[c])).join(', ')})\n` +
        `  ON CONFLICT(id) DO UPDATE SET ${actualizar} WHERE excluded.actualizado_en > pedidos.actualizado_en;`,
    )
    .join('\n');
}
