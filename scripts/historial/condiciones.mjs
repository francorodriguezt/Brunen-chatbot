/**
 * Lo que el Excel de pedidos ya contesta (D168): quién paga un precio propio, qué negocios pagan mayorista sin estar
 * marcados como minimarket, qué empresas reciben siempre lo mismo, y cuánto se ha cobrado de verdad.
 *
 * Solo lógica, sin leer ni escribir archivos. El programa es `scripts/cargar-historial.mjs`.
 *
 * Nada se aplica solo: un precio es una decisión del negocio. Se propone en una hoja (`csvDeRevision`), una persona marca
 * "SI" en lo que está bien y recién eso se convierte en SQL. Lo que se imprime (`respuestasDelExcel`) son totales: ningún
 * nombre, teléfono, dirección ni texto escrito a mano.
 */

import { diaSemana, sumarDias } from '../../src/despacho.ts';
import { normalizarTelefono } from '../../src/identidad.ts';
import { PRECIO_MAYORISTA, TABLA_PRECIOS } from '../../src/precios.ts';
import { sql } from './convertir.mjs';

/** Un precio de hace más de 6 meses no dice cuánto paga hoy. */
const DIAS_DE_PRECIO = 180;
/** Con menos pedidos iguales seguidos puede ser una excepción (un descuento, un error de tipeo). */
const PEDIDOS_IGUALES = 3;
/** Para decir "todos pagaban eso ese mes" hacen falta varios pedidos parecidos. */
const MUESTRAS_DEL_MES = 5;
const DIAS_DE_RITMO = 120;
const MINIMO_PARA_RITMO = 5;
/** Qué parte de los pedidos tiene que calzar para llamarlo un ritmo (o una cantidad) fijo. */
const PARTE_REGULAR = 0.7;
const DIAS_DE_COMUNAS = 180;

const pesos = (n) => `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
const litros = (tipo) => `${tipo.slice(0, 2)} L`;
const esCargaInicial = (p) => /carga\s*inicial/i.test(p.observaciones);
const numeroDeDia = (fecha) => Date.parse(`${fecha}T00:00:00Z`) / 86_400_000;

function contar(lista) {
  const cuenta = new Map();
  for (const x of lista) cuenta.set(x, (cuenta.get(x) ?? 0) + 1);
  return [...cuenta].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? orden[medio] : Math.round((orden[medio - 1] + orden[medio]) / 2);
}

const tramoDe = (tipo, cantidad, tabla) =>
  tabla.find((t) => t.tipo === tipo && cantidad >= t.desde && (t.hasta === null || cantidad <= t.hasta));

/** El precio por bidón que más se repitió cada mes, por grupo de cliente y tramo: así se reconoce una lista antigua. */
function preciosDeCadaMes(pedidos, tabla) {
  const grupos = new Map();
  for (const p of pedidos) {
    const [l] = p.lineas;
    if (l.precioUnitario === null || esCargaInicial(p)) continue;
    const clave = `${p.fecha.slice(0, 7)}|${p.tipoCliente}|${l.tipo}|${tramoDe(l.tipo, l.cantidad, tabla)?.desde}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), l.precioUnitario]);
  }
  return (p) => {
    const [l] = p.lineas;
    const precios = grupos.get(`${p.fecha.slice(0, 7)}|${p.tipoCliente}|${l.tipo}|${tramoDe(l.tipo, l.cantidad, tabla)?.desde}`) ?? [];
    const [comun] = contar(precios);
    return precios.length >= MUESTRAS_DEL_MES && comun[1] > precios.length / 2 ? comun[0] : null;
  };
}

/**
 * Las propuestas, una por condición: `{ que, nombre, telefono, valor, porque }`. Los pedidos vienen de `convertir`,
 * ordenados por fecha.
 */
export function proponer(pedidos, hoy, tabla = TABLA_PRECIOS) {
  const comunDelMes = preciosDeCadaMes(pedidos, tabla);
  const porTelefono = new Map();
  for (const p of pedidos) if (p.telefono) porTelefono.set(p.telefono, [...(porTelefono.get(p.telefono) ?? []), p]);

  const propuestas = [];
  for (const [telefono, suyos] of porTelefono) {
    const ultimo = suyos.at(-1);
    const nombre = suyos.findLast((p) => p.nombre)?.nombre ?? '';
    const tipo = suyos.findLast((p) => p.tipoCliente)?.tipoCliente ?? '';
    const propuesta =
      tipo === 'empresa' || ultimo.formaPago === 'plan' ? fijoDe(suyos, hoy) : precioDe(suyos, tipo, hoy, tabla, comunDelMes);
    if (propuesta) propuestas.push({ nombre, telefono, ...propuesta });
  }
  const orden = ['precio especial', 'minimarket', 'pedido fijo'];
  return propuestas.sort((a, b) => orden.indexOf(a.que) - orden.indexOf(b.que) || a.nombre.localeCompare(b.nombre, 'es'));
}

/** ¿Pagó las últimas veces un mismo precio, que no es el de la lista de hoy ni el que pagaban todos ese mes? */
function precioDe(suyos, tipo, hoy, tabla, comunDelMes) {
  const desde = sumarDias(hoy, -DIAS_DE_PRECIO);
  const ultimos = suyos
    .filter((p) => p.fecha >= desde && p.lineas[0].tipo === '20L' && p.lineas[0].precioUnitario !== null && !esCargaInicial(p))
    .slice(-PEDIDOS_IGUALES);
  if (ultimos.length < PEDIDOS_IGUALES) return null;
  const precio = ultimos[0].lineas[0].precioUnitario;
  if (ultimos.some((p) => p.lineas[0].precioUnitario !== precio)) return null;
  const deLista = (p) => (tipo === 'minimarket' ? PRECIO_MAYORISTA : tramoDe('20L', p.lineas[0].cantidad, tabla)?.precio);
  if (ultimos.some((p) => precio === deLista(p) || precio === comunDelMes(p))) return null;
  const esperado = [...new Set(ultimos.map(deLista))].map(pesos).join(' o ');
  if (precio === PRECIO_MAYORISTA)
    return {
      que: 'minimarket',
      valor: 'SI',
      porque: `Pagó el precio mayorista (${pesos(precio)}) en sus últimos ${PEDIDOS_IGUALES} pedidos y no está marcado como minimarket. Con la lista pagaría ${esperado}.`,
    };
  return {
    que: 'precio especial',
    valor: String(precio),
    porque: `Pagó ${pesos(precio)} por bidón de 20 L en sus últimos ${PEDIDOS_IGUALES} pedidos (el último, ${ultimos.at(-1).fecha}). Con la lista pagaría ${esperado}.`,
  };
}

const textoDelFijo = (f) => `${f.cantidad} de ${litros(f.tipo)} cada ${f.cadaDias} días desde ${f.proxima}`;

/** ¿Recibe siempre lo mismo, cada la misma cantidad de días? */
function fijoDe(suyos, hoy) {
  const recientes = suyos.filter((p) => p.fecha >= sumarDias(hoy, -DIAS_DE_RITMO) && !esCargaInicial(p));
  const fechas = [...new Set(recientes.map((p) => p.fecha))];
  if (fechas.length < MINIMO_PARA_RITMO) return null;
  const intervalos = fechas.slice(1).map((f, i) => numeroDeDia(f) - numeroDeDia(fechas[i]));
  const cadaDias = mediana(intervalos);
  if (cadaDias < 1 || cadaDias > 60) return null;
  const margen = Math.max(1, Math.round(cadaDias * 0.2));
  const aTiempo = intervalos.filter((d) => Math.abs(d - cadaDias) <= margen).length;
  const [[comun, veces]] = contar(recientes.map((p) => `${p.lineas[0].cantidad}|${p.lineas[0].tipo}`));
  if (aTiempo < intervalos.length * PARTE_REGULAR || veces < recientes.length * PARTE_REGULAR) return null;

  let proxima = fechas.at(-1);
  while (proxima <= hoy) proxima = sumarDias(proxima, cadaDias);
  if (diaSemana(proxima) === 0) proxima = sumarDias(proxima, 1); // los domingos no hay reparto
  const [cantidad, tipo] = comun.split('|');
  return {
    que: 'pedido fijo',
    valor: textoDelFijo({ cantidad: Number(cantidad), tipo, cadaDias, proxima }),
    porque: `${fechas.length} entregas en 4 meses; ${aTiempo} de ${intervalos.length} a su ritmo y ${veces} de ${recientes.length} con esa cantidad.`,
  };
}

// ---------------------------------------------------------------- la hoja para revisar

const ENCABEZADO = ['Aplicar', 'Qué', 'Cliente', 'Teléfono', 'Valor', 'Por qué'];
/** Con espacios, Excel lo deja como texto: "56911111111" lo puede mostrar (y guardar) como 5,69E+10. */
const telefonoConEspacios = (t) => (/^569\d{8}$/.test(t) ? `+56 9 ${t.slice(3, 7)} ${t.slice(7)}` : `+${t}`);

/** Para abrir en Excel: punto y coma (el separador en Chile), BOM y sin fórmulas. "Aplicar" nace vacío: lo llena una persona. */
export function csvDeRevision(propuestas) {
  const celda = (v) => {
    const texto = /^[=+\-@]/.test(v) && !/^\+\d[\d ]+$/.test(v) ? `'${v}` : v;
    return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  const filas = [ENCABEZADO, ...propuestas.map((p) => ['', p.que, p.nombre, telefonoConEspacios(p.telefono), p.valor, p.porque])];
  return `\ufeff${filas.map((f) => `${f.map(celda).join(';')}\r\n`).join('')}`;
}

const sinTildes = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
const APROBADO = new Set(['si', 's', 'x', 'ok']);

function leerFijo(valor) {
  const m = /^(\d{1,3}) de (20|12|10) ?l cada (\d{1,2}) dias desde (\d{4}-\d{2}-\d{2})$/.exec(sinTildes(valor));
  if (!m) return null;
  const [cantidad, cadaDias, proxima] = [Number(m[1]), Number(m[3]), m[4]];
  const real = new Date(`${proxima}T00:00:00Z`);
  if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== proxima) return null;
  return cantidad >= 1 && cantidad <= 200 && cadaDias >= 1 && cadaDias <= 60 ? { tipo: `${m[2]}L`, cantidad, cadaDias, proxima } : null;
}

/** Lo que la persona aprobó. Una fila que no se entiende no se adivina: se avisa con su número y no se aplica. */
export function leerRevision(filas) {
  const acciones = [];
  const errores = [];
  filas.forEach((fila, i) => {
    if (i === 0 || !APROBADO.has(sinTildes(fila[0]))) return;
    const error = (motivo) => errores.push(`Fila ${i + 1}: ${motivo}.`);
    const que = sinTildes(fila[1]);
    const telefono = normalizarTelefono(String(fila[3] ?? ''));
    if (!telefono) return error('el teléfono no se entiende');
    if (que === 'minimarket') return acciones.push({ que, telefono });
    if (que === 'precio especial') {
      const precio = Number(String(fila[4] ?? '').replace(/[$.\s]/g, ''));
      if (!Number.isInteger(precio) || precio < 100 || precio > 20_000)
        return error('el precio no se entiende (un número, por ejemplo 3500)');
      return acciones.push({ que, telefono, precio });
    }
    if (que === 'pedido fijo') {
      const fijo = leerFijo(fila[4]);
      if (!fijo) return error('el pedido fijo no se entiende (por ejemplo: 10 de 20 L cada 7 días desde 2026-12-23)');
      return acciones.push({ que, telefono, ...fijo });
    }
    return error('no sé aplicar esa condición');
  });
  return { acciones, errores };
}

/** El SQL de lo aprobado. Se puede correr dos veces, y no pisa lo que una persona ya puso en el panel. */
export function sentenciasDeCondiciones(acciones, ahora) {
  const ficha = (telefono) => `(SELECT cliente_id FROM telefonos_cliente WHERE telefono = ${sql(telefono)})`;
  const lineas = acciones.map((a) => {
    if (a.que === 'precio especial')
      return `UPDATE clientes SET precio_especial_20l = ${a.precio}, actualizado_en = ${ahora} WHERE id = ${ficha(a.telefono)} AND precio_especial_20l IS NULL;`;
    if (a.que === 'minimarket')
      return `UPDATE clientes SET tipo_cliente = 'minimarket', actualizado_en = ${ahora} WHERE id = ${ficha(a.telefono)} AND tipo_cliente IN ('', 'hogar');`;
    return `INSERT INTO pedidos_fijos (cliente_id, telefono, lineas, cada_dias, proxima_fecha, activo, notas, creado_en, actualizado_en) SELECT cliente_id, telefono, ${sql(JSON.stringify([{ tipo: a.tipo, cantidad: a.cantidad }]))}, ${a.cadaDias}, ${sql(a.proxima)}, 1, 'Del historial del Excel', ${ahora}, ${ahora} FROM telefonos_cliente WHERE telefono = ${sql(a.telefono)} ON CONFLICT (cliente_id) DO NOTHING;`;
  });
  return lineas.length > 0 ? `-- Condiciones aprobadas en la hoja de revisión (D168).\n${lineas.join('\n')}\n` : '';
}

// ---------------------------------------------------------------- respuestas, solo totales

const frecuencias = (valores, maximo = 4) =>
  contar(valores)
    .slice(0, maximo)
    .map(([v, n]) => `${pesos(v)} (${n} ${n === 1 ? 'vez' : 'veces'})`)
    .join(' · ');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Lo que contestan los datos a las preguntas abiertas para el dueño y la operadora. Solo totales: se puede pegar en un
 * chat. `comunaDe` es `detectarComuna` del bot: una comuna que no reconoce se cuenta, pero no se muestra lo escrito.
 */
export function respuestasDelExcel(pedidos, hoy, { comunaDe, tabla = TABLA_PRECIOS }) {
  const lineas = [];
  const desdePrecio = sumarDias(hoy, -DIAS_DE_RITMO);
  const conPrecio = pedidos.filter((p) => p.fecha >= desdePrecio && p.lineas[0].precioUnitario !== null && !esCargaInicial(p));

  lineas.push('', 'PRECIOS COBRADOS A HOGARES EN LOS ÚLTIMOS 4 MESES');
  for (const t of tabla) {
    const suyos = conPrecio.filter((p) => p.tipoCliente === 'hogar' && tramoDe(p.lineas[0].tipo, p.lineas[0].cantidad, tabla) === t);
    if (suyos.length === 0) continue;
    const cuantos =
      t.hasta === null
        ? t.desde === 1
          ? 'cualquier cantidad'
          : `${t.desde} o más bidones`
        : t.hasta === t.desde
          ? `${t.desde} bidón`
          : `${t.desde} a ${t.hasta} bidones`;
    const [[comun, veces]] = contar(suyos.map((p) => p.lineas[0].precioUnitario));
    const aviso = comun === t.precio ? '' : '  <-- distinto de la lista';
    lineas.push(
      `  ${cuantos} de ${litros(t.tipo)}: la lista dice ${pesos(t.precio)}; lo más cobrado fue ${pesos(comun)} (${veces} de ${suyos.length})${aviso}`,
    );
  }

  lineas.push('', 'PRECIO POR BIDÓN A MINIMARKETS EN LOS ÚLTIMOS 4 MESES');
  for (const tipo of ['20L', '12L', '10L']) {
    const suyos = conPrecio.filter((p) => p.tipoCliente === 'minimarket' && p.lineas[0].tipo === tipo);
    if (suyos.length > 0) lineas.push(`  ${litros(tipo)}: ${frecuencias(suyos.map((p) => p.lineas[0].precioUnitario))}`);
  }

  lineas.push('', 'CARGA INICIAL EN EL ÚLTIMO AÑO (total cobrado)');
  const cargas = pedidos.filter((p) => p.fecha >= sumarDias(hoy, -365) && esCargaInicial(p) && p.total !== null);
  for (const tipo of ['20L', '12L', '10L'])
    for (const cantidad of [...new Set(cargas.filter((p) => p.lineas[0].tipo === tipo).map((p) => p.lineas[0].cantidad))].sort(
      (a, b) => a - b,
    )) {
      const suyas = cargas.filter((p) => p.lineas[0].tipo === tipo && p.lineas[0].cantidad === cantidad);
      lineas.push(`  ${plural(cantidad, 'envase', 'envases')} de ${litros(tipo)}: ${frecuencias(suyas.map((p) => p.total))}`);
    }
  if (cargas.length === 0) lineas.push('  Ningún pedido dice "carga inicial".');

  lineas.push('', 'COMUNAS CON ENTREGAS EN LOS ÚLTIMOS 6 MESES');
  const conComuna = pedidos.filter((p) => p.fecha >= sumarDias(hoy, -DIAS_DE_COMUNAS) && p.comuna).map((p) => comunaDe(p.comuna));
  const enLista = (atendida) =>
    contar(conComuna.filter((c) => c && c.atendida === atendida).map((c) => c.nombre))
      .map(([nombre, n]) => `${nombre} ${n}`)
      .join(' · ') || 'ninguna';
  lineas.push(`  De las 12 que atiende el bot: ${enLista(true)}`);
  lineas.push(`  Fuera de esas 12: ${enLista(false)}`);
  lineas.push(`  Sin reconocer: ${conComuna.filter((c) => !c).length}`);

  lineas.push('', 'PALABRAS EN LA FORMA DE PAGO (todo el historial)');
  for (const [palabra, es] of [
    ['plan', (p) => p.formaPago === 'plan'],
    ['abono', (p) => /forma de pago en el excel:[^|]*abono/i.test(p.observaciones)],
    ['debe', (p) => /forma de pago en el excel:[^|]*deb/i.test(p.observaciones)],
  ]) {
    const suyos = pedidos.filter(es);
    if (suyos.length === 0) continue;
    const tipos = contar(suyos.map((p) => p.tipoCliente || 'sin tipo')).map(([t, n]) => `${t} ${n}`);
    const clientes = new Set(suyos.map((p) => p.telefono || p.nombre)).size;
    lineas.push(
      `  ${palabra}: ${plural(suyos.length, 'pedido', 'pedidos')} de ${plural(clientes, 'cliente', 'clientes')} (${tipos.join(', ')}); ${suyos.filter((p) => p.estadoPago === 'pagado').length} figuran pagados`,
    );
  }

  const porDia = new Map();
  for (const p of pedidos)
    if (p.fecha >= sumarDias(hoy, -90) && p.fecha < hoy && p.lineas[0].tipo === '20L')
      porDia.set(p.fecha, (porDia.get(p.fecha) ?? 0) + p.lineas[0].cantidad);
  if (porDia.size > 0)
    lineas.push(
      '',
      'BIDONES DE 20 L POR DÍA EN LOS ÚLTIMOS 3 MESES',
      `  Lo normal: ${mediana([...porDia.values()])}. El día más alto: ${Math.max(...porDia.values())}. Días de reparto: ${porDia.size}.`,
    );
  return lineas;
}

// ---------------------------------------------------------------- cuándo y cuánto cargar

/** Deja solo los pedidos hasta ese día, y los clientes que tienen alguno. */
export function hastaElDia(resultado, hasta) {
  if (!hasta) return resultado;
  const pedidos = resultado.pedidos.filter((p) => p.fecha <= hasta);
  const telefonos = new Set(pedidos.map((p) => p.telefono));
  return { ...resultado, pedidos, clientes: resultado.clientes.filter((c) => telefonos.has(c.telefono)) };
}

/** Por qué no conviene cargar ahora, o null si se puede. `otros`: pedidos que no vienen del Excel. */
export function puedeCargar({ historicos, otros, hasta }) {
  if (historicos === 0 && otros > 0)
    return `La base tiene ${otros} pedidos que no vienen del Excel. Si son de las pruebas, límpialos antes (npm run limpiar-pruebas): después de cargar clientes reales ya no se puede.`;
  if (historicos > 0 && otros > 0 && !hasta)
    return 'El historial ya se cargó y el panel está en uso: un pedido anotado en los dos lados quedaría duplicado. Agrega --hasta AAAA-MM-DD con el último día que se anotó solo en el Excel.';
  return null;
}
