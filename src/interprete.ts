/**
 * Intérprete de mensajes por reglas (Etapa 3). Sin red, sin secretos y sin LLM: texto -> datos.
 *
 * Principio 1: el intérprete solo EXTRAE lo que dijo el cliente (tipo, cantidad, fecha como texto,
 * comuna). No calcula precios ni fechas de entrega: eso es de precios.ts y despacho.ts.
 * Lo que no entiende queda como "desconocido" para que el LLM de respaldo lo intente después.
 */

import type { TipoBidon } from './precios';
import { detectarComuna } from './comunas';
import { preparar } from './texto';

/** "no_especificado": el cliente pidió bidones sin decir de cuántos litros. */
export type TipoBidonPedido = TipoBidon | 'no_especificado';

export interface ItemInterpretado {
  tipo: TipoBidonPedido;
  /** null = el cliente nombró el tipo pero no dijo cuántos. */
  cantidad: number | null;
}

// "bidoness", "bidonez": se tolera la letra repetida del final, frecuente al escribir rápido. En Chile al bidón también se
// le dice "recarga" o "agua" ("2 recargas de 20", D121).
// "bidoncitos": el diminutivo también (exploración con variantes de escritura, D151).
const NOMBRE = /(?:[bv]idon(?:e?[sz]+|[cs]?it[oa]s?)?|botellon(?:e?s+)?|garrafon(?:e?s+)?|garrafas?|recargas?|aguas?)/.source;
const UNIDADES = /(?:unidad(?:es)?|unids?|uds?)/.source;
const TIPO = /(?:10|12|20)/.source;
const UNIDAD = /(?:\s+(?:l|lt|lts|lit|lits|ltr|ltrs|litros?))?/.source;
// Lo que se dice entre el nombre y los litros: "de", "del", "de los de" o "de agua de" ("3 bidones de agua de 20 litros", D151).
const LIGA = /(?:de\s+los\s+de\s+|de\s+agua\s+de\s+|de\s+agua\s+|agua\s+de\s+|del\s+|de\s+)?/.source;

// "2 bidones de 20", "2 de 20", "2 bidones de 20 litros", "2 de los de 20", "2 unidades de 20"
const CANTIDAD_Y_TIPO = new RegExp(
  String.raw`\b(\d{1,3})\s+(?:(?:${NOMBRE}|${UNIDADES})\s+${LIGA}|de\s+(?:los\s+de\s+)?)(${TIPO})${UNIDAD}\b`,
  'g',
);
// "bidon de 20 x 3"
const TIPO_POR_CANTIDAD = new RegExp(String.raw`\b(?:${NOMBRE}\s+${LIGA}|de\s+)(${TIPO})${UNIDAD}\s+x\s+(\d{1,3})\b`, 'g');
// "2 x 20", "2x20 lts" (el texto ya viene como "2 x 20"): primero la cantidad, después los litros.
const CANTIDAD_POR_TIPO = new RegExp(String.raw`\b(\d{1,3})\s+x\s+(${TIPO})${UNIDAD}\b`, 'g');
// "20 lts x 3": los litros llevan su unidad, así que la cantidad es la otra.
const TIPO_CON_UNIDAD_POR_CANTIDAD = new RegExp(String.raw`\b(${TIPO})\s+(?:l|lt|lts|ltr|ltrs|litros?)\s+x\s+(\d{1,3})\b`, 'g');
// "20 x 3": los litros primero y sin unidad. Se aplica después de "2 x 20", así "20 x 20" queda como 20 de 20.
const TIPO_SUELTO_POR_CANTIDAD = new RegExp(String.raw`\b(${TIPO})\s+x\s+(\d{1,3})\b`, 'g');
// "4 bidones" (sin tipo)
const SOLO_CANTIDAD = new RegExp(String.raw`\b(\d{1,3})\s+${NOMBRE}\b`, 'g');
// "bidon de 20", "bidones de 12 litros" (sin cantidad)
const NOMBRE_Y_TIPO = new RegExp(String.raw`\b(${NOMBRE})\s+${LIGA}(${TIPO})${UNIDAD}\b`, 'g');
// "20 litros" (sin cantidad ni nombre)
const SOLO_TIPO_CON_UNIDAD = new RegExp(String.raw`\b(${TIPO})\s+(?:l|lt|lts|ltr|ltrs|litros?)\b`, 'g');
// "2 de los grandes": dice cuántos, no cuántos litros (D121).
const CANTIDAD_Y_ADJETIVO = /\b(\d{1,3})\s+(?:de\s+)?(?:l[oa]s\s+)?(?:grandes?|chic[oa]s?|pequen[oa]s?)\b/g;
// "2 d 20" y "dos de a 20" son "2 de 20" (D121).
// "Una recarga de 2 bidones" (P12): el "una" no es otro bidón, son 2. Sin esto se leían 3.
const UNA_RECARGA_DE = new RegExp(String.raw`\b1 (?:recarga|carga|pedido|encargo) de (?=\d{1,3}\s+${NOMBRE}\b)`, 'g');
const aclararDe = (t: string): string =>
  t
    .replace(UNA_RECARGA_DE, '')
    .replace(/\b(\d{1,3}) d (?=(?:10|12|20)\b)/g, '$1 de ')
    .replace(/\bde a (?=(?:10|12|20)\b)/g, 'de ');

interface Hallazgo {
  posicion: number;
  largo: number;
  item: ItemInterpretado;
}

function aTipo(litros: string): TipoBidon {
  return `${litros}L` as TipoBidon;
}

function conCantidad(tipo: TipoBidonPedido, cantidad: string): ItemInterpretado | null {
  const n = Number(cantidad);
  return n > 0 ? { tipo, cantidad: n } : null;
}

function buscar(texto: string, patron: RegExp, aItem: (grupos: string[]) => ItemInterpretado | null): Hallazgo[] {
  const hallazgos: Hallazgo[] = [];
  for (const m of texto.matchAll(patron)) {
    const item = aItem(m.slice(1).map((grupo) => grupo ?? ''));
    if (item) hallazgos.push({ posicion: m.index ?? 0, largo: m[0].length, item });
  }
  return hallazgos;
}

/** Tapa con espacios los tramos ya usados, para que otra regla no los lea dos veces. */
function tapar(texto: string, hallazgos: readonly Hallazgo[]): string {
  let resultado = texto;
  for (const { posicion, largo } of hallazgos) {
    resultado = resultado.slice(0, posicion) + ' '.repeat(largo) + resultado.slice(posicion + largo);
  }
  return resultado;
}

/**
 * Bidones que pidió el cliente, en el orden en que los nombró. Si repite un tipo, suma
 * ("2 de 20 y 1 de 20" -> 3 de 20): la operadora confirma igual (el bot registra y propone).
 */
export function extraerItems(texto: string): ItemInterpretado[] {
  let restante = aclararDe(preparar(texto));
  const hallazgos: Hallazgo[] = [];

  const aplicar = (patron: RegExp, aItem: (grupos: string[]) => ItemInterpretado | null) => {
    const nuevos = buscar(restante, patron, aItem);
    restante = tapar(restante, nuevos);
    hallazgos.push(...nuevos);
  };

  aplicar(CANTIDAD_Y_TIPO, ([cantidad = '', litros = '']) => conCantidad(aTipo(litros), cantidad));
  aplicar(TIPO_POR_CANTIDAD, ([litros = '', cantidad = '']) => conCantidad(aTipo(litros), cantidad));
  aplicar(TIPO_CON_UNIDAD_POR_CANTIDAD, ([litros = '', cantidad = '']) => conCantidad(aTipo(litros), cantidad));
  aplicar(CANTIDAD_POR_TIPO, ([cantidad = '', litros = '']) => conCantidad(aTipo(litros), cantidad));
  aplicar(TIPO_SUELTO_POR_CANTIDAD, ([litros = '', cantidad = '']) => conCantidad(aTipo(litros), cantidad));
  aplicar(SOLO_CANTIDAD, ([cantidad = '']) => conCantidad('no_especificado', cantidad));
  aplicar(CANTIDAD_Y_ADJETIVO, ([cantidad = '']) => conCantidad('no_especificado', cantidad));
  aplicar(NOMBRE_Y_TIPO, ([nombre = '', litros = '']) => ({
    tipo: aTipo(litros),
    // "bidon de 20" es uno; "bidones de 20" no dice cuántos.
    cantidad: /[sz]+$/.test(nombre) ? null : 1,
  }));
  aplicar(SOLO_TIPO_CON_UNIDAD, ([litros = '']) => ({ tipo: aTipo(litros), cantidad: null }));

  const porTipo = new Map<TipoBidonPedido, ItemInterpretado>();
  for (const { item } of hallazgos.sort((a, b) => a.posicion - b.posicion)) {
    const previo = porTipo.get(item.tipo);
    if (!previo) {
      porTipo.set(item.tipo, { ...item });
    } else if (previo.cantidad !== null || item.cantidad !== null) {
      previo.cantidad = (previo.cantidad ?? 0) + (item.cantidad ?? 0);
    }
  }
  return [...porTipo.values()];
}

/**
 * Si el mensaje habla de los vacíos ("no dejé los vacíos", "los vacíos están en portería"). Lo usa
 * "¿cuándo llega?" (P12): esa respuesta no pasa por el intérprete y lo de los vacíos se perdía.
 */
export function hablaDeLosVacios(texto: string): boolean {
  const t = preparar(texto);
  return DEVOLUCION.test(t) || VACIOS_LISTOS.test(t) || /\bno alcance a dejar(?:los|las)?\b/.test(t);
}

/**
 * "No alcancé a dejar los vacíos", "no los dejé", "salí temprano y no tengo los vacíos" (chats reales, D128): sin los vacíos
 * el equipo suele pasar la entrega al día siguiente, así que al cliente no se le promete el día.
 */
export function sinVaciosListos(texto: string): boolean {
  return /\bno (?:alcance|alcanzamos|pude|pudimos|deje|dejamos|tengo|tenemos|encontre|encontramos)\b.{0,40}\b(?:dejar|deje|vacios?|envases?|bidones)\b|\bno los (?:deje|dejamos|tengo|tenemos)\b|\bsin (?:los )?(?:vacios|envases)\b/.test(
    preparar(texto),
  );
}

/** "3 bidones pequeños", "los chicos": quiere un tamaño menor, así que se le pregunta solo por 12 o 10 (D128). */
export function pideBidonChico(texto: string): boolean {
  return /\b(?:pequen[oa]s?|chic[oa]s?|chiquit[oa]s?)\b/.test(preparar(texto));
}

/** "2 de las grandes", "los grandes": quiere el de 20 L (D157). No se supone: sirve para no anotarle uno más chico. */
export function pideBidonGrande(texto: string): boolean {
  return /\bgrandes?\b/.test(preparar(texto));
}

/** Si el mensaje tiene un verbo de pedir ("quiero", "mándame"...). */
export function tieneVerboDePedido(texto: string): boolean {
  return VERBO_PEDIDO.test(sinQuienLoTrae(preparar(texto)));
}

/**
 * Si el mensaje dice con un número cuántos bidones quiere (D95): "3 de 20" o "2x20" sí; "el bidón de 20" no (es una
 * pregunta por el precio de uno, aunque se lea como un bidón).
 */
export function diceCuantos(texto: string): boolean {
  const t = aclararDe(preparar(texto));
  return [CANTIDAD_Y_TIPO, TIPO_POR_CANTIDAD, TIPO_CON_UNIDAD_POR_CANTIDAD, CANTIDAD_POR_TIPO, TIPO_SUELTO_POR_CANTIDAD].some((patron) =>
    new RegExp(patron.source).test(t),
  );
}

const DIAS_SEMANA: Readonly<Record<string, string>> = {
  lunes: 'lunes',
  martes: 'martes',
  miercoles: 'miércoles',
  jueves: 'jueves',
  viernes: 'viernes',
  sabado: 'sábado',
  domingo: 'domingo',
};

const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
const DIA_Y_MES = new RegExp(String.raw`\b\d{1,2} de (?:${MESES})\b`, 'g');
// "para el 20", "pal 15", "el dia 15", "2 de 20 el 15"; no cuando es parte de "15/11" o "15 de noviembre", ni cuando el número
// son litros o bidones ("el 20 lts", "el 12 x 2").
const DIA_SUELTO = new RegExp(
  String.raw`\b(?:para el dia|para el|pal dia|pal|el dia|el)\s+(\d{1,2})(?![/\d])(?!\s+(?:de|l|lt|lts|ltr|ltrs|litros?|x)\b)(?!\s+${NOMBRE}\b)\b`,
  'g',
);
// Días que el cliente descarta: "mañana no, el jueves" (mañana) y "el jueves, no el viernes" (viernes). Se buscan en el
// texto con sus comas, porque sin ellas "no el viernes" podría ser cualquiera de los dos.
const PALABRA_FECHA = String.raw`(?:pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)`;
const DESCARTADA_POR_NO_DESPUES = new RegExp(String.raw`\b(${PALABRA_FECHA})\s*(?:no|tampoco)\b`, 'g');
const DESCARTADA_POR_NO_ANTES = new RegExp(String.raw`[,;.]\s*(?:no|tampoco)\s+(?:el\s+|para\s+el\s+|para\s+)?(${PALABRA_FECHA})\b`, 'g');

function fechasDescartadas(texto: string): Set<string> {
  const conComas = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
  const fuera = new Set<string>();
  for (const patron of [DESCARTADA_POR_NO_DESPUES, DESCARTADA_POR_NO_ANTES]) {
    for (const m of conComas.matchAll(patron)) if (m[1]) fuera.add(m[1]);
  }
  return fuera;
}

// Fechas que no se pueden calcular con seguridad: otra semana, el mes, "en N días", antes o después de un día, fiestas (D127).
const FECHA_VAGA = new RegExp(
  String.raw`\b(?:${[
    String.raw`semana (?:que viene|proxima|siguiente|entrante)`,
    String.raw`proxima semana`,
    String.raw`(?:la )?otra semana`,
    String.raw`(?:a )?(?:fin|fines|finales|principios|comienzos|mediados) de (?:mes|semana|ano|${MESES})`,
    // "la semana del 14", "la semana del lunes 16", "la última semana de noviembre" (D148). "La quincena" no: casi siempre es
    // cuándo paga ("pago a la quincena"), no cuándo quiere el agua.
    String.raw`semana del? (?:dia )?\d{1,2}`,
    String.raw`semana del? (?:lunes|martes|miercoles|jueves|viernes|sabado)`,
    String.raw`(?:primera|segunda|tercera|cuarta|ultima) semana de (?:mes|ano|${MESES})`,
    String.raw`mes (?:que viene|proximo|siguiente)`,
    String.raw`proximo mes`,
    String.raw`(?:en|dentro de|de aqui a|de aca a) \d{1,2} (?:dias?|semanas?|meses|mes)`,
    String.raw`(?:despues|antes) del? (?:dia )?\d{1,2}`,
    String.raw`a partir del? (?:dia )?\d{1,2}`,
    String.raw`(?:para|en|despues de|antes de) (?:la )?(?:navidad|ano nuevo|las fiestas|fiestas|vacaciones)`,
    String.raw`cuando (?:vuelva|regrese|llegue|pueda)`,
    // "pal finde" (D157): puede ser el sábado o el lunes; antes se ignoraba y el pedido se confirmaba solo para mañana.
    String.raw`finde`,
  ].join('|')})\b`,
);

// "Buen finde", "que tengan un lindo fin de semana": se despide, no pide para ese día.
const DESPEDIDA_ANTES = /\b(?:buen|lindo|feliz|excelente|bonito|gran|rico|descansad[oa])\s*$/;

// "Cuando llegue" o "cuando pueda" hablando del pago o de un aviso ("pago cuando llegue el repartidor", "avísame cuando llegue")
// no es la fecha del pedido: antes tapaba el "mañana" y mandaba el pedido a revisión (revisión de D151). Solo mira unas pocas
// palabras antes, para que "pago el viernes, mándame 3 cuando pueda" siga siendo una fecha vaga.
const CUANDO_DE_PAGO_O_AVISO =
  /\b(?:pago|pagar|pagare|paga|pagamos|abono|abonar|transfiero|transferir|transferire|avisa\w*|avisen|aviso|llama\w*|llamen|escribe\w*)\b(?:\s+\S+){0,3}\s*$/;

const FECHA_VAGA_TODAS = new RegExp(FECHA_VAGA.source, 'g');

function fechaVaga(t: string): RegExpMatchArray | null {
  for (const m of t.matchAll(FECHA_VAGA_TODAS)) {
    if (m[0].startsWith('cuando') && CUANDO_DE_PAGO_O_AVISO.test(t.slice(0, m.index))) continue;
    if (/^fin/.test(m[0]) && DESPEDIDA_ANTES.test(t.slice(0, m.index))) continue;
    return m;
  }
  return null;
}

/**
 * Cuándo quiere el pedido, como texto ("mañana", "viernes", "15 de noviembre"). No calcula la
 * fecha de entrega. "en la mañana" es una hora del día, no el día siguiente.
 */
export function extraerFecha(texto: string): string | undefined {
  const t = preparar(texto);
  // Una fecha que el bot no sabe calcular ("la semana que viene", "fin de mes", "en dos semanas") se devuelve tal cual: la
  // entrega queda "no entendida" y una persona la confirma. Antes se ignoraba y se prometía el día más próximo (D127).
  const vaga = fechaVaga(t);
  if (vaga) return vaga[0].trim();
  return fechasEncontradas(texto, t)[0]?.fecha;
}

interface FechaEncontrada {
  posicion: number;
  fin: number;
  fecha: string;
  /** Un número de día ("15 de enero", "31/12", "el 15"), no una palabra ("mañana", "viernes"). */
  numerica: boolean;
}

// El día que se nombra para pagar ("pago el viernes", "te pago el lunes", "transfiero el lunes") no es la fecha de entrega: antes se
// confirmaba la entrega para ese día (revisión de D151). Solo vale "verbo de pago + día", mirando unas pocas palabras antes de la
// fecha y sin cruzar un "para" ni una forma de pago ("pago efectivo para el viernes" o "pago en efectivo el lunes" siguen siendo la
// entrega). El día antes del verbo ("traer 3 el lunes, transfiero") es ambiguo y se deja como entrega.
const PAGO_ANTES = new RegExp(
  String.raw`\b(?:pago|pagar|pagare|paga|pagamos|pagaremos|abono|abonar|abonare|transfiero|transferir|transferire|transferimos|deposito|depositare)\b(?: (?!para\b|pal\b|efectivo|cash|contado|transferencia|tarjeta|debito|redcompra|webpay|cheque|entreg\w*|traig\w*|mand\w*|lleg\w*|necesit\w*|quier\w*)\S+){0,3} $`,
);
const PARA_ANTES = /\b(?:para|pal|pa)(?: (?:el|la|este|esta))? $/;

// "Transfiero, el lunes": con una coma entre el verbo de pago y el día, el día es de entrega (se mira el texto con sus comas, porque
// `preparar` las borra).
const COMA_DESPUES_DEL_PAGO = new RegExp(
  String.raw`\b(?:pago|pagar|pagare|paga|pagamos|pagaremos|abono|abonar|abonare|transfiero|transferir|transferire|transferimos|deposito|depositare)\b[^,;.]*[,;.]\s*(?:para |pal |pa )?(?:el |la )?(${PALABRA_FECHA})\b`,
  'g',
);

function diasTrasUnaComaDePago(texto: string): Set<string> {
  const conComas = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
  const dias = new Set<string>();
  for (const m of conComas.matchAll(COMA_DESPUES_DEL_PAGO)) if (m[1]) dias.add(m[1]);
  return dias;
}

function enContextoDePago(t: string, inicio: number): boolean {
  // "Para el viernes, transfiero": con "para" delante, el día es de entrega.
  if (PARA_ANTES.test(t.slice(0, inicio))) return false;
  return PAGO_ANTES.test(t.slice(0, inicio));
}

/** El día que el cliente nombra para pagar ("pago el viernes"): no cuenta como fecha de entrega. */
export function diaDePago(texto: string): string | undefined {
  return fechasEncontradas(texto, preparar(texto), false, true)[0]?.fecha;
}

const DIA_CON_NUMERO =
  /\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo) (?:el |dia )?([1-9]|[12]\d|3[01])(?: de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre))?(?= *(?:$|[,.;!?]|por|para|gracias|en|a|y|hola))/g;

/**
 * Las fechas que dice el mensaje, en el orden en que aparecen. Por defecto, la primera coincidencia válida de cada patrón (con
 * eso `extraerFecha` se queda con la primera); con `todas`, cada coincidencia ("jueves … domingo" son dos del mismo patrón).
 */
function fechasEncontradas(texto: string, t: string, todas = false, dePago = false): FechaEncontrada[] {
  const candidatos: FechaEncontrada[] = [];
  const descartadas = fechasDescartadas(texto);
  const trasComaDePago = diasTrasUnaComaDePago(texto);

  // Toma la primera coincidencia válida de cada patrón; después gana la que aparece antes en el texto.
  const agregar = (patron: RegExp, aFecha: (m: RegExpMatchArray) => string | null, numerica = false) => {
    for (const m of t.matchAll(patron)) {
      if (descartadas.has(m[0])) continue;
      // Por defecto se ignoran los días de pago; con `dePago` se buscan solo esos.
      if ((enContextoDePago(t, m.index ?? 0) && !trasComaDePago.has(m[0])) !== dePago) continue;
      const fecha = aFecha(m);
      if (fecha) {
        const posicion = m.index ?? 0;
        candidatos.push({ posicion, fin: posicion + m[0].length, fecha, numerica });
        if (!todas) return;
      }
    }
  };

  agregar(/\bpasado manana\b/g, () => 'pasado mañana');
  // "mñn", "mañna": formas rápidas de "mañana" (ya sin tilde: la ñ queda como n).
  agregar(/\b(?:manana|mnna|mnn|manna|manan)\b/g, (m) => (/\b(?:la|esta)\s$/.test(t.slice(0, m.index ?? 0)) ? null : 'mañana'));
  agregar(/\bhoy\b/g, () => 'hoy');
  // "Esta mañana" no: suele contar algo que ya pasó.
  agregar(/\besta (?:tarde|noche)\b/g, () => 'hoy');
  // "Lunes 11 de enero" es esa fecha y no el próximo lunes (D181). "Jueves 2 de 20" son 2 bidones para el jueves.
  agregar(DIA_CON_NUMERO, (m) => `${DIAS_SEMANA[m[1] ?? '']} ${Number(m[2])}${m[3] ? ` de ${m[3]}` : ''}`);
  agregar(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/g, (m) => DIAS_SEMANA[m[1] ?? ''] ?? null);
  // "Av. 10 de Julio 450" es una calle, no el 10 de julio.
  agregar(
    DIA_Y_MES,
    (m) => {
      const antes = t.slice(0, m.index ?? 0);
      const despues = t.slice((m.index ?? 0) + m[0].length);
      return /\b(?:av|avda|avenida|calle|pasaje|psje) $/.test(antes) || /^ \d{3,5}\b/.test(despues) ? null : m[0];
    },
    true,
  );
  agregar(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, (m) => m[0], true);
  agregar(DIA_SUELTO, (m) => (Number(m[1]) >= 1 && Number(m[1]) <= 31 ? `el ${Number(m[1])}` : null), true);

  return candidatos.sort((a, b) => a.posicion - b.posicion);
}

// Hablar con duda o a futuro ("no sé si pedir 3", "tal vez", "estoy pensando", "creo que voy a necesitar 3 más adelante"): el
// bot no confirma solo algo que el cliente mismo no sabe si quiere; lo ve una persona (exploración con mensajes etiquetados, D149).
const HABLA_CON_DUDA =
  /\b(?:no se si|estoy pensando|estaba pensando|tal vez|talvez|quizas|quiza|capaz que|a lo mejor|puede que|creo que (?:voy a )?(?:necesitar|necesito|pedir|pido|quiero)|mas adelante)\b/;

/** true si el cliente habla de pedir con duda o sin decidirse. */
export function habloConDuda(texto: string): boolean {
  return HABLA_CON_DUDA.test(preparar(texto));
}

// Una alternativa que solo vale si falta lo primero ("y si no tienen 2 de 12", "en su defecto 2 de 12"): el bot la anotaría como otro
// ítem firme y la cobraría. Exige un número cerca, para no confundirla con "si no hay problema" (revisión de D151).
const ALTERNATIVA_CONDICIONAL =
  /\b(?:(?:y |o )?si no (?:tienen|tiene|hay|queda|quedan|alcanza|alcanzan|pueden)|de no (?:haber|tener|tenerlos|tenerlas)|en caso de no (?:haber|tener)|en su defecto|ojala)\b(?: \S+){0,4}? \d/;

/** true si el mensaje deja un ítem solo para el caso de que falte otro ("y si no tienen 2 de 12"). */
export function alternativaCondicional(texto: string): boolean {
  return ALTERNATIVA_CONDICIONAL.test(preparar(texto));
}

// Una cantidad aproximada o con límite ("unos 3", "más o menos 3", "hasta 3", "por lo menos 3", "aunque sea 2", "3 como máximo"): el
// número no es firme y el bot lo confirmaría tal cual (revisión de D151). Exige el número pegado a la palabra, para no tocar
// "hasta las 6" ni "como siempre".
const CANTIDAD_APROXIMADA = new RegExp(
  String.raw`\b(?:unos|unas|como|mas o menos|aprox(?:imadamente)?|alrededor de|cerca de|casi|maximo|minimo|hasta|por lo menos|a lo menos|a lo mas|aunque sea|como minimo|como maximo) (?:de )?\d|\d[a-z0-9 ]{0,20}?\b(?:como maximo|como minimo|maximo|minimo|aprox(?:imadamente)?|mas o menos)\b`,
);

/** true si la cantidad que dice el mensaje es aproximada o un límite ("unos 3", "máximo 3", "aunque sea 2"). */
export function cantidadAproximada(texto: string): boolean {
  return CANTIDAD_APROXIMADA.test(preparar(texto));
}

// Un pedido urgente ("urgente", "ahora mismo", "de inmediato", "lo antes posible", "me urge"): el bot no puede entregar antes del
// siguiente día de despacho y lo anotaría como uno normal; una persona ve si se puede antes (revisión de D151).
const PIDE_URGENCIA =
  /\b(?:urgente|urgentemente|con urgencia|me urge|nos urge|ahora mismo|de inmediato|inmediatamente|lo antes posible|cuanto antes)\b/;

/** true si el cliente pide el pedido con urgencia ("urgente", "ahora mismo", "lo antes posible"). */
export function pideUrgencia(texto: string): boolean {
  return PIDE_URGENCIA.test(preparar(texto));
}

// Un pedido que pide otro precio o un descuento ("a 3000 cada uno", "con descuento", "más barato", "me hacen un precio"): el bot no
// negocia precios (los decide el dueño) y confirmaría al de lista como si lo pedido se hubiera aceptado (revisión de D151).
const PIDE_OTRO_PRECIO = new RegExp(
  String.raw`\b(?:descuentos?|rebajas?|cupon|mas barat[oa]s?|me (?:hacen|hace|dejan|dan|pueden hacer|pueden dejar) (?:un |el )?(?:precio|descuento|rebaja)|a \$? ?\d{1,2}[. ]?\d{3} (?:cada|c/u|pesos|el bidon|por bidon)|\$ ?\d{1,2}[. ]?\d{3} (?:cada|c/u|el bidon|por bidon))`,
);

/** true si el cliente pide otro precio, un descuento o algo más barato: el bot no lo negocia. */
export function pideOtroPrecio(texto: string): boolean {
  return PIDE_OTRO_PRECIO.test(preparar(texto));
}

// "3 de 20 igual que el pedido del lunes", "como el del viernes", "lo mismo del martes": el día nombra un pedido anterior, no la fecha de
// entrega. Con "para" o "siempre" en medio ("como siempre para el lunes") sí es la fecha pedida (revisión de D151).
const REFERENCIA_A_OTRO_PEDIDO = new RegExp(
  String.raw`\b(?:igual|lo mismo|mismo|como)(?: (?!para\b|pal\b|siempre\b)\S+){0,5} (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana pasada)\b`,
);

/** true si el mensaje compara con un pedido de otro día ("igual que el del lunes"): ese día no es la fecha que pide. */
export function refiereAOtroPedido(texto: string): boolean {
  return REFERENCIA_A_OTRO_PEDIDO.test(preparar(texto));
}

// Que el cliente diga que es una empresa o que tiene plan mensual (la ficha puede estar desactualizada o ser un negocio nuevo):
// las empresas con plan mensual siempre las ve una persona (CLAUDE.md, principio 3 y regla 14). No cuenta "la empresa del agua".
// (El texto preparado ya cambió "una" por "1".)
const DICE_SER_EMPRESA =
  /\b(?:somos (?:(?:una|la|1) )?(?:empresa|pyme|compania)|(?:soy|somos) de (?:(?:una|la|1) )?empresa|plan mensual|(?:mi|nuestra) empresa|para (?:la|mi|nuestra) empresa)\b/;

/** true si el mensaje dice que el cliente es una empresa o tiene plan mensual (exploración con mensajes etiquetados, D149). */
export function diceSerEmpresa(texto: string): boolean {
  return DICE_SER_EMPRESA.test(preparar(texto));
}

/**
 * Los días distintos que pidió en un mismo mensaje ("para mañana para el 15 de enero", "para el viernes, para hoy"), en el orden
 * en que aparecen, o null si dijo uno solo. El bot toma el primero; con dos distintos no sabe cuál vale y lo confirma una persona
 * (exploración con mensajes etiquetados, D149). El mismo día dicho con dos palabras ("viernes 11 de diciembre", "hoy lunes") es uno.
 */
export function fechasPedidasDistintas(texto: string): string[] | null {
  const t = preparar(texto);
  // Una fecha vaga ya queda "no entendida" y la revisa una persona.
  if (fechaVaga(t)) return null;
  const distintas: FechaEncontrada[] = [];
  for (const c of fechasEncontradas(texto, t, true)) {
    // El mismo día repetido ("para el viernes, repito, para el viernes") es uno solo.
    if (distintas.some((d) => d.fecha === c.fecha)) continue;
    const anterior = distintas[distintas.length - 1];
    // "Viernes" y "11 de diciembre" dentro de "viernes 11 de diciembre" son la misma fecha.
    if (anterior && c.posicion < anterior.fin) continue;
    if (anterior) {
      const entre = t.slice(anterior.fin, c.posicion);
      // Un número de día pegado a un día o a una fecha dice lo mismo ("viernes 11 de diciembre", "viernes el 11"); dos palabras
      // seguidas también ("hoy lunes", "mañana jueves"). Con algo más en medio ("para", "y", "o") son días distintos.
      if (c.numerica ? /^\s+(?:(?:el|del|dia)\s+)?$/.test(entre) : /^\s+$/.test(entre)) continue;
    }
    distintas.push(c);
  }
  return distintas.length > 1 ? distintas.map((c) => c.fecha) : null;
}

// ---------------------------------------------------------------------------------------------
// Intención. Las listas de frases son lo que se amplía cuando un mensaje real se entiende mal
// (y ese mensaje, anonimizado, se agrega a tests/mensajes.json). Se buscan sobre texto ya
// normalizado: sin tildes, en minúsculas y con los números en cifras.
// ---------------------------------------------------------------------------------------------

export type Intencion =
  | 'pedido'
  | 'repetir_pedido'
  | 'pregunta'
  | 'reclamo'
  | 'factura'
  | 'proveedor'
  | 'pago'
  | 'envases'
  | 'cambio'
  | 'saludo'
  | 'cierre'
  | 'desconocido';

/** `entrega`: "¿para hoy se puede?", "¿alcanzo para hoy?", "¿cuánto se demoran?": cuándo le pueden entregar si pide ahora (D127). */
export type TipoPregunta =
  | 'precio'
  | 'zona'
  | 'horario'
  | 'pago'
  | 'minimo'
  | 'envases'
  | 'entrega'
  | 'informacion'
  /** "¿Reparten el 24?": por un día en particular (D198). */
  | 'dia_de_reparto';

/** Qué debería hacer el bot después. Las decisiones finales son de las etapas de pedido y alertas. */
export type AccionSugerida = 'escalar' | 'preguntar_tipo' | 'preguntar_cantidad' | 'preguntar_pedido';

/**
 * Resultado del intérprete. Es el mismo contrato JSON de tests/mensajes.json (por eso las claves
 * van en snake_case) y el que se le pedirá al LLM de respaldo: así los dos pasan por la misma validación.
 */
export interface Interpretacion {
  intencion: Intencion;
  items: ItemInterpretado[];
  fecha_texto?: string;
  comuna_mencionada?: string;
  /** Solo con intención "envases": cuántos envases vacíos quiere devolver el cliente. */
  envases_a_retirar?: number;
  tipo_pregunta?: TipoPregunta;
  accion?: AccionSugerida;
  /** Cómo dice que va a pagar, si lo dice con claridad ("pago en efectivo"). Se anota en el pedido. */
  forma_pago?: FormaDePagoMencionada;
  /** Pide envases nuevos ("no tengo envases", "con envase nuevo"): es carga inicial, que cuesta más que la recarga. */
  pide_envase?: true;
  /** Además de pedir, habló de vacíos para retirar (D121): queda en la nota del pedido. */
  menciona_vacios?: true;
  /** Pide "para" un lugar que no es su casa ni una comuna (D137): una persona confirma dónde se entrega. */
  lugar_mencionado?: string;
}

/** Las formas de pago que el cliente puede nombrar, con las mismas palabras que usa el panel (D52). */
export type FormaDePagoMencionada = 'efectivo' | 'transferencia' | 'redcompra';

// ---------------------------------------------------------------------------------------------
// Validación de ítems que vienen de fuera del intérprete: la respuesta de la IA y la memoria guardada
// en D1. Los dos usan el mismo contrato, así que se revisan con las mismas reglas.
// ---------------------------------------------------------------------------------------------

export const TIPOS_BIDON_PEDIDO: ReadonlySet<string> = new Set<TipoBidonPedido>(['10L', '12L', '20L', 'no_especificado']);
/** Tope de cantidad que acepta el contrato (el intérprete lee hasta 3 dígitos). */
export const CANTIDAD_MAXIMA = 999;
const MAX_ITEMS = 5;

/** Un entero de 1 a CANTIDAD_MAXIMA, o null. */
export function enteroValido(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= CANTIDAD_MAXIMA ? valor : null;
}

/** null = no cumple el contrato (no es "sin ítems": eso es una lista vacía). Suma los ítems del mismo tipo. */
export function validarItems(crudo: unknown): ItemInterpretado[] | null {
  if (crudo === undefined) return [];
  if (!Array.isArray(crudo) || crudo.length > MAX_ITEMS) return null;
  const porTipo = new Map<TipoBidonPedido, ItemInterpretado>();
  for (const elemento of crudo) {
    if (typeof elemento !== 'object' || elemento === null) return null;
    const { tipo, cantidad } = elemento as Record<string, unknown>;
    if (typeof tipo !== 'string' || !TIPOS_BIDON_PEDIDO.has(tipo)) return null;
    if (cantidad !== null && enteroValido(cantidad) === null) return null;
    const previo = porTipo.get(tipo as TipoBidonPedido);
    if (!previo) {
      porTipo.set(tipo as TipoBidonPedido, { tipo: tipo as TipoBidonPedido, cantidad: cantidad as number | null });
    } else if (previo.cantidad !== null || cantidad !== null) {
      previo.cantidad = (previo.cantidad ?? 0) + ((cantidad as number | null) ?? 0);
    }
  }
  return [...porTipo.values()];
}

const palabras = (...frases: string[]): RegExp => new RegExp(String.raw`\b(?:${frases.join('|')})\b`);

// Principio 3: reclamos, facturas y pagos a proveedores se derivan siempre a una persona.
// Ante la duda se escala (principio 4), por eso estas listas son generosas.
const RECLAMO = palabras(
  'nadie vino',
  'no vino nadie',
  'no vinieron',
  'reclamo',
  'reclamos',
  'reclamar',
  'queja',
  'quejas',
  'quejarme',
  'defectuoso',
  'defectuosa',
  'roto',
  'rota',
  'rotos',
  'rotas',
  'sucio',
  'sucia',
  'sucios',
  'sucias',
  'danado',
  'danada',
  'danados',
  'danadas',
  'sello abierto',
  'sin sello',
  'derramado',
  'derramada',
  'gotea',
  'goteando',
  'filtra',
  'filtrando',
  'pesimo',
  'pesima',
  'mal sabor',
  'mal gusto',
  'gusto raro',
  'gusto malo',
  'gusto feo',
  'gusto extrano',
  'gusto a cloro',
  'gusto a plastico',
  'olor raro',
  'olor feo',
  'salio mala',
  'salio malo',
  'vino mala',
  'vino malo',
  'no tocaron',
  'nunca tocaron',
  'nadie toco',
  'sabor raro',
  'sabor feo',
  'huele mal',
  'mal olor',
  'olor raro',
  'olor feo',
  'agua rara',
  'venia rara',
  'venia raro',
  'viene rara',
  'viene raro',
  'color raro',
  'turbia',
  'turbio',
  'no llego',
  'no me llego',
  'no han llegado',
  'no ha llegado',
  'no llegaron',
  'aun no llega',
  'todavia no llega',
  'aun no llegan',
  'todavia no llegan',
  'me faltaron',
  'me falto',
  // "Me llegó 1 bidón menos", "llegó incompleto" (D127): un faltante es un reclamo, no un pedido.
  'bidon menos',
  'bidones menos',
  'de menos',
  'llego incompleto',
  'llego incompleta',
  'vino incompleto',
  'vino incompleta',
  'incompleto',
  'incompleta',
  'faltaron',
  // "El repartidor no vino" (D127): no vino, no pasó.
  'no vino',
  'no ha venido',
  'no han venido',
  'no ha pasado',
  'no han pasado',
  'no paso',
  'no pasaron',
  'se equivocaron',
  'se equivoco',
  'equivocado',
  'equivocada',
  'me cobraron de mas',
  'cobro de mas',
  'cobraron mal',
  'mala atencion',
  'inaceptable',
  'molesto',
  'molesta',
  'enojado',
  'enojada',
  // D121: llegó mal, llegó de menos, atrasos y fallas del bidón ("un" y "uno" ya llegan como "1").
  'mal el pedido',
  'pedido mal',
  'llego mal',
  'llegaron mal',
  'vino mal',
  'venia mal',
  'llego 1 menos',
  'llegaron menos',
  'trajeron menos',
  'vino 1 menos',
  'falta 1 bidon',
  'falta 1 recarga',
  'me falta 1',
  'faltan bidones',
  'falto 1 bidon',
  'se demoraron',
  'demoraron mucho',
  'demoraron demasiado',
  'pedido atrasado',
  'pedido esta atrasado',
  'viene atrasado',
  'van atrasados',
  'no funciona',
  'sarro',
  'hongos',
  'moho',
  'tapa mala',
  'tapa rota',
  'tapa suelta',
  'mal sellado',
  'mal sellada',
  'sin tapa',
  'trizado',
  'trizada',
  'mal estado',
  'fuga',
  'se esta filtrando',
  'sabe raro',
  'sabe mal',
  'sabe feo',
  // "No me ha llegado" es un reclamo (D78); también un envase ajeno o que llegó abierto.
  'no me ha llegado',
  'no me han llegado',
  'no me llega',
  'no me llegaron',
  'sabor extrano',
  'olor extrano',
  'agua extrana',
  'no es mio',
  'no es nuestro',
  'estaba abierto',
  'estaba abierta',
  'venia abierto',
  'venia abierta',
  'llego abierto',
  'llego abierta',
  'vino abierto',
  'vino abierta',
  // Dichos a la chilena que aparecieron al mezclar pedidos con reclamos (exploración con mensajes etiquetados, D149): con el verbo
  // delante, porque "tengo poca agua" o "me quedé sin agua" son pedidos, no reclamos.
  '(?:venia|venian|llego|llegaron|vino|vinieron|traia|traian|trajo|trajeron) (?:con )?(?:poca|menos) agua',
  'menos de lo (?:que )?(?:pedi|pedido|solicite|solicitado|encargue|encargado)',
  'mal educado',
  'mal educada',
  'maleducado',
  'maleducada',
  'grosero',
  'grosera',
  'mal trato',
  'me trato mal',
  'me trataron mal',
  'me hablo mal',
  'me hablaron mal',
  'falta de respeto',
  // "Pedí 3 y nunca vino nadie": lo que nunca llegó es un reclamo (exploración con mensajes etiquetados, D149).
  'nunca vino',
  'nunca vinieron',
  'nunca llego',
  'nunca llegaron',
  'nunca me llego',
  'nunca me llegaron',
  'nunca me trajeron',
  'nunca trajeron',
  // Calidad, espera y vuelto (sonda de reclamos, revisión de D151): sin esto iban a "no entendido", sin la alerta de un reclamo.
  'nunca llega',
  'nunca llegan',
  'huele raro',
  'huele mal',
  'huele feo',
  'mal olor',
  'olor raro',
  'olor feo',
  'olor a cloro',
  'olor a plastico',
  'con gotera',
  'gotea',
  'goteando',
  'llevo esperando',
  'llevamos esperando',
  'no me dieron (?:el )?vuelto',
  'no me dio (?:el )?vuelto',
  // "No recibí los 3 de 20", "recibí 2 pero pedí 3", "me faltó 1": lo que no llegó completo es un reclamo (revisión de D150).
  'no recibi',
  'no recibimos',
  'no he recibido',
  'no hemos recibido',
  'recibi (?:solo|solamente|menos|apenas)',
  'solo recibi',
  'recibi [a-z0-9 ]{0,25}pero (?:pedi|solicite)',
  '(?:me|nos) (?:falto|faltaron)',
);
// PENDIENTE (dueño): ¿el bot maneja boletas o también las deriva? Mientras tanto se derivan.
const FACTURA = palabras(
  'factura',
  'facturas',
  'facturar',
  'facturacion',
  'boleta',
  'boletas',
  'nota de credito',
  'nota de debito',
  'guia de despacho',
  'rut',
);
const PROVEEDOR = palabras('proveedor', 'proveedores', 'cobranza', 'me deben', 'cuando me pagan', 'pago pendiente');
// Frases específicas: "semana pasada" o "repetir" sueltas también aparecen en preguntas y reclamos.
const REPETIR = palabras(
  'lo de siempre',
  'de siempre',
  'como siempre',
  'lo mismo',
  'lo habitual',
  'lo de costumbre',
  'mismo pedido',
  'repetir el pedido',
  'repite el pedido',
  'repetir pedido',
  'lo de la semana pasada',
  'lo de la vez pasada',
  'lo de la ultima vez',
  'lo de la otra vez',
  'como la otra vez',
  'igual que siempre',
  'igual que antes',
  'igual que la vez pasada',
  'igual que la semana pasada',
  'igual que la ultima vez',
  'como la vez pasada',
  'como la ultima vez',
);
// "Lo de siempre pero 4", "lo de siempre, agrega 2", "lo de siempre pero sin los vacíos": repetir el último pedido con un cambio. El bot
// lo repetía tal cual e ignoraba el cambio (revisión de D151). Antes de mirar si hay cambio se quitan la frase de repetir y las fechas
// ("para el viernes", "mañana", "el 15 de enero"), que sí se aceptan.
const REPETIR_TODAS = new RegExp(REPETIR.source, 'g');
/**
 * "El mismo caballero de siempre", "excelente como siempre", "me da lo mismo" (D181): no piden su último pedido. "De siempre" vale
 * detrás de "lo", el pedido, los bidones o una cantidad; "como siempre", al principio o con un verbo de pedir.
 */
const NO_REPITE =
  /(?<!\b(?:lo|los|las|pedido|cantidad|bidon|bidones|botellon|botellones|recargas?|aguas?|encargo|orden|\d{1,2}) )(?<!^)(?<!^(?:hola|buenas) )\bde siempre\b|\b(?:excelente|bueno|buena|rico|rica|rapido|rapida|puntual|puntuales|bien|mal|tarde|temprano|atrasados?|amables?|perfecto|genial|gracias|atentos?|malo|mala) como siempre\b|\b(?:da|dan|es|era|seria|sea) lo mismo\b|\blo mismo (?:digo|le digo|pienso|pregunto)\b/g;
const SOLO_FECHAS = new RegExp(
  String.raw`\b(?:pasado manana|manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo|el \d{1,2}(?: de [a-z]+)?|\d{1,2}/\d{1,2}(?:/\d{2,4})?|esta (?:tarde|noche)|mas tarde)\b`,
  'g',
);
const SOLO_PARA = /\b(?:para|pal|pa)\b(?: (?:el|la))?/g;
const CAMBIO_AL_REPETIR = new RegExp(
  String.raw`\d|\b(?:sin|agrega\w*|suma\w*|ademas|mas|menos|excepto|cambi\w*|en vez|en lugar|solo|solamente|otros?|otras?)\b|\bpero [a-z]`,
);

/** true si pide "lo de siempre" pero con un cambio ("pero 4", "agrega 2", "sin los vacíos"): repetirlo tal cual sería ignorarlo. */
export function repiteConCambios(texto: string): boolean {
  const t = preparar(texto);
  if (!REPETIR.test(t)) return false;
  const resto = t.replace(REPETIR_TODAS, ' ').replace(SOLO_FECHAS, ' ').replace(SOLO_PARA, ' ');
  return CAMBIO_AL_REPETIR.test(resto);
}

// "Lo de siempre y 2 de 12 más": "lo de siempre" es un ítem más, no un adverbio ("3 de 20 como siempre"). Con otros bidones nombrados,
// el bot anotaría solo los nuevos y perdería lo habitual (revisión de D151).
const PIDE_LO_HABITUAL =
  /\b(?:lo de siempre|lo mismo|lo habitual|lo de costumbre|el mismo pedido|mismo pedido|repite el pedido|repetir el pedido|repetir pedido)\b/;

/** true si el mensaje nombra "lo de siempre" como un ítem del pedido (no como "3 de 20 como siempre"). */
export function nombraLoHabitual(texto: string): boolean {
  return PIDE_LO_HABITUAL.test(preparar(texto));
}

// "El que me trae el agua" (chats reales, P16) dice quién reparte, no pide: sin esa frase no queda ningún verbo de pedir.
const QUIEN_LO_TRAE =
  /\b(?:el|la|los|las|quien|senor|senora|joven|chofer|repartidor)(?: que)? (?:me |nos )?(?:trae|traen|trajo|deja|dejo|dejan|entrega|entregan|lleva|llevan)\b/g;
const sinQuienLoTrae = (t: string): string => t.replace(QUIEN_LO_TRAE, ' ');
const VERBO_PEDIDO = palabras(
  'quiero',
  'quisiera',
  'queria',
  'necesito',
  'necesitamos',
  'necesitaria',
  'solicito',
  'pido',
  'kiero',
  'nesesito',
  'necesto',
  'podrian traer',
  'podria traer',
  'podrias traer',
  'podrian traerme',
  'podria traerme',
  'traerme',
  'mandarme',
  'enviarme',
  'podrian mandar',
  'podria mandar',
  'me traerian',
  'me mandarian',
  'mandenme',
  'traiganme',
  'envienme',
  'pedir',
  'encargar',
  'encargo',
  'agendar',
  'anota',
  'anotame',
  'ponme',
  'dame',
  'deme',
  'dejame',
  'mandame',
  'mandeme',
  'traeme',
  'traigame',
  'enviame',
  'envieme',
  'me puede traer',
  'me pueden traer',
  'puede traer',
  'pueden traer',
  'me puede mandar',
  'me pueden mandar',
  'me puede enviar',
  'me pueden enviar',
  'me trae',
  'me traen',
  'me manda',
  'me mandan',
  'me envia',
  'me envian',
  // P12: "¿me puedes llevar 4 a Ñuñoa mañana?".
  'me puedes llevar',
  'me puede llevar',
  'me pueden llevar',
  'me podrias llevar',
  'me podria llevar',
  'me podrian llevar',
  'llevarme',
  'me llevas',
  'me lleva',
  'me llevan',
  'lleveme',
  'llevame',
  // De tú (D176): "me traes agua", "¿me puedes traer agua?". "Me dejas los bidones en conserjería" es una indicación: no va.
  'me traes',
  'me puedes traer',
  'me podrias traer',
  'me podria traer',
  'me podrian traer',
);
// Con un verbo de pedir pero sin bidones nombrados, solo es pedido si hablan del producto ("necesito ayuda" no lo es).
const MENCIONA_PRODUCTO = palabras(
  'bidon',
  'bidones',
  'vidon',
  'vidones',
  'botellon',
  'botellones',
  'garrafon',
  'garrafones',
  'agua',
  'recarga',
  'recargas',
  'carga',
  'cargas',
);
const PEDIR_EXPLICITO = palabras('pedir', 'pido', 'encargar', 'encargo', 'agendar', 'pedido');
// Hablan de envases propios, no de pedir: "tengo 3 bidones vacios para devolver".
const DEVOLUCION = palabras(
  'vacio',
  'vacios',
  'vacia',
  'vacias',
  'devolver',
  'devolucion',
  // "Devolví 3 de 20": contó lo que ya devolvió, no pide (exploración con mensajes etiquetados, D149).
  'devolvi',
  'devolvimos',
  'devolvieron',
  'retirar',
  'retiran',
  'retiren',
  'envase',
  'envases',
  'buscar los bidones',
  'buscar los vacios',
  'busquen los bidones',
);
// "Tengo los vacíos", "me quedan 2": cuentan qué hay, no qué se pide.
const DE_LO_QUE_TIENE = /^(?:y )?(?:hola )?(?:ya )?(?:tengo|tenemos|me quedan|quedan|quedaron|deje|dejamos|dejo|te dejo|les dejo)\b/;
/** Dónde se separan las ideas de un mensaje, para mirar cada parte por separado. */
// La "y" se corta sin tragarse sus espacios (cada parte se normaliza después): con `\s+y\s+`, muchos espacios seguidos lo hacían
// cuadrático (alerta de CodeQL; el tope de MAXIMO_PARA_SEPARAR lo acotaba, pero así ya no depende de él).
const SEPARADORES = /[,;.?!\n]|(?<=\s)y(?=\s)/i;
/** Más largo que esto no se separa por partes: cada parte se vuelve a normalizar y el plan gratis da 10 ms de CPU. */
const MAXIMO_PARA_SEPARAR = 600;
const PUEDE_SER_LO_QUE_TIENE = /\b(?:tengo|tenemos|quedan|quedaron|deje|dejamos|dejo)\b/;
// "Las 2 recargas recibidas", "ayer me dejaron 3 de 20" o "te debo las 2" cuentan lo que ya pasó, no piden (D121).
const YA_ENTREGADO =
  /\b(?:recibid[oa]s?|recibi|me llegaron|llegaron (?:bien|perfecto|excelente|genial|a tiempo)|gracias por (?:los|las) \d{1,3}|ya llegaron|me dejaron|me trajeron|trajeron|dejaron|entregaron|estaban|de ayer|te debo|les debo|le debo)\b/;
// "Acabo de transferir las 2 recargas", "paso a pagar las 3": pagan lo que ya pidieron (D121).
// También "pagué 3 de 20 ayer" y "te transferí por 3 de 20", con el verbo pegado a la cantidad (exploración, D149).
const PAGA_LO_PEDIDO =
  /\b(?:(?:las|los|de las|de los|por las|por los) \d{1,3} (?:recargas?|bidones|aguas|botellones|de)|(?:pague|pagamos|transferi|transferimos|deposite|abone) (?:por )?\d{1,3} (?:recargas?|bidones|aguas|botellones|de))\b/;
const PAGO_DE_ALGO = /\b(?:pague|transferi|transferimos|transferir|deposite|abone|pago de|el pago|dejo pago|paso a pagar)\b/;
// "Mándenme 2", "necesito 3 para mañana": cuántos, sin decir el tamaño. Solo de 1 a 9, para no leer "quiero 12" como doce.
// "¿Me puedes traer 3 mañana?", "me mandas 4", "agéndame 3 para el lunes" (D176): de tú o de usted, y con el día pegado.
const DIA_DICHO = '(?:hoy|pasado ma[nñ]ana|ma[nñ]ana|(?:el |este )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))';
/** Cuántos, sin tamaño: 1 a 9, o dos cifras que no sean un tamaño de bidón (10, 12 y 20 no se sabe qué son). */
const CUANTOS = String.raw`[1-9]|1[13-9]|2[1-9]|[3-9]\d`;
const PIDE_ALGO = [
  'quiero|necesito|necesitamos|manda|manden|mandame|mandeme|mandenme|traigan|traeme|traigame|traiganme',
  'enviame|envieme|envienme|envien|dejame|agendame|anotame|anoteme|puede ser|pueden ser',
  'agregame|agregale|agrega|sumame|sumale|(?:puedes?|pueden|podrias?|podrian) (?:traer|mandar|enviar|dejar)(?:me|nos)?',
  'dame|deme|denme|(?:me|nos) (?:trae[sn]?|manda[sn]?|envia[sn]?|deja[sn]?|da[sn]?)',
  '(?:me|nos) (?:puedes?|pueden|podrias?|podrian) (?:traer|mandar|enviar|dejar)',
].join('|');
const CANTIDAD_SUELTA = new RegExp(
  String.raw`\b(?:${PIDE_ALGO}) (?:(?:hoy|ma[nñ]ana) )?(${CUANTOS})(?: mas(?= (?:para |pa |${DIA_DICHO})))?(?= ?(?:[?!.]*$|\?|porfa|porfis|porfavor|por favor|x favor|para |pa |${DIA_DICHO}\b))`,
);
/** "¿A qué hora me traes 3?", "¿cuándo me traen 2?" preguntan por lo que ya pidió: ese número no es un pedido nuevo (D176). */
const PREGUNTA_ANTES_DEL_VERBO = /\b(?:a que hora|cuando|que dia|cuanto|cuantos) (?:me|nos) /;
// "¿Me puedes llevar 4 a Ñuñoa mañana?" (P12): con una comuna después, el número son bidones. Solo se usa
// si el mensaje nombra una comuna, y nunca antes de una hora ("llévame 2 a las 3").
const CANTIDAD_A_COMUNA =
  /\b(?:me puedes llevar|me puede llevar|me pueden llevar|me podrias llevar|me podria llevar|me podrian llevar|llevarme|llevame|lleveme|me llevas|me lleva|me llevan|quiero|necesito|necesitamos|mandame|mandeme|mandenme|me traen|me mandan|traeme|traiganme) ([1-9]\d?) (?:a|para|en) (?!las? \d)/;
// "3, y cóbrame los envases": una sola cantidad suelta junto a la carga inicial (P12).
const NUMERO_SUELTO = /\b(\d{1,2})\b/g;
// "Se me acabó el agua", "nos quedamos sin agua": quiere pedir, aunque no diga cuánto.
const SE_QUEDO_SIN =
  /\b(?:se (?:me |nos )?(?:acabo|termino|acabaron|terminaron) (?:el |la |los )?(?:agua|bidones|recargas)|(?:me quede|nos quedamos|quede|quedamos) sin (?:agua|bidones|recargas)|no (?:me |nos )?quedan? (?:nada de )?(?:agua|bidones|recargas))\b/;
// "¿Tienen agua hoy?", "¿venden bidones?" (D181): quiere pedir. Con algo más ("agua con gas", "bidones de 5") lo ve una persona.
const PREGUNTA_SI_HAY = new RegExp(
  String.raw`(?<!\bno )\b(?:tienen?|tienes|venden?|(?:les |le )?quedan?|hay(?=.*\?)) (?:agua|bidones|recargas|botellones)(?: disponibles?)?(?: (?:para |pa )?${DIA_DICHO})?[ ?!.]*$`,
);
// "Quiero ser cliente": se le pregunta cuánto quiere.
const QUIERE_SER_CLIENTE = /\b(?:(?:quiero|quisiera|como puedo|como) (?:ser|hacerme) cliente|me hago cliente)\b/;
// Sin verbo, pero pide: "agua para mañana porfa".
const PIDE_SIN_VERBO = /^(?:hola |buenas )?(?:agua|recargas?|bidones)\b/;
const CON_PORFA = /\b(?:por ?fa(?:vor)?|porfis|x ?fa(?:vor)?|x favor)\b/;
const COMO_PEDIR = /\bcomo (?:(?:hago|se hace|puedo hacer|realizo) (?:1 |el )?pedido|pido|puedo pedir)\b/;
// Pide envases nuevos (carga inicial), no devuelve: "2 bidones de 20 con envase nuevo", "no tengo envases".
const NO_TIENE_ENVASES =
  /(?<!\bsi )\b(?:no (?:tengo|tenemos)|sin) (?:los |ningun )?(?:envases?|bidon|bidones|botellon|botellones)\b(?! vaci)/;
/** "No tengo envases" (D181): hay que ofrecerle la carga inicial. "¿Y si no tengo?" es solo una pregunta. */
export const diceQueNoTieneEnvases = (texto: string): boolean => NO_TIENE_ENVASES.test(preparar(texto));
const SIN_ENVASE = palabras(
  'envase nuevo',
  'envases nuevos',
  'bidon nuevo',
  'bidones nuevos',
  'sin envase',
  'sin envases',
  'no tengo envase',
  'no tengo envases',
  'no tengo bidon',
  'no tengo bidones',
  'con envase',
  'con envases',
  'carga inicial',
  'primera vez',
  // P12: pedir que le cobren los envases es una carga inicial, no una devolución.
  'cobrar los envases',
  'cobrar el envase',
  'cobrarme los envases',
  'cobrarme el envase',
  'cobrame los envases',
  'cobreme los envases',
  'comprar los envases',
  'comprar el envase',
  'comprar envases',
  'comprar los bidones',
  'comprar bidones',
);
// Cancelar, cambiar o mover un pedido que ya hizo: lo ve una persona (no se anota otro pedido encima).
// En Chile "cancelar" también es pagar ("cancelo en efectivo"): ese uso se quita antes de buscar.
const CAMBIO = palabras(
  'cancelar',
  'cancela',
  'cancelo',
  'cancelen',
  'cancelame',
  // "Mejor cancélalo" (D192): el pronombre pegado al verbo.
  'cancelalo',
  'cancelala',
  'cancelalos',
  'cancelalas',
  'anular',
  'anula',
  'anulo',
  'anulen',
  'ya no quiero',
  'ya no necesito',
  'no quiero el pedido',
  'no lo quiero',
  'no los quiero',
  // "Mejor no, no quiero los 3 de 20", "no necesito 3 de 20": dejan sin efecto lo pedido; lo ve una persona (exploración, D149).
  // ("Mejor no" solo no va: mientras el bot espera la dirección ya tiene su propio manejo.)
  'no (?:quiero|necesito) (?:los |las )\\d{1,3}',
  'no necesito \\d{1,3} (?:de \\d{1,2}|bidon\\w*)',
  'ya no (?:deja|dejes|manden|mandes|traigan|traigas|envien|envies)',
  'cambiar el pedido',
  'cambiar mi pedido',
  'cambiar pedido',
  'cambio el pedido',
  'cambio de pedido',
  'modificar el pedido',
  'modificar mi pedido',
  'modificar pedido',
  'corregir el pedido',
  'corregir mi pedido',
  // El mismo cambio con el verbo en imperativo, y "ya no lo necesito" (revisión de D151): sin esto se anotaba otro pedido encima.
  '(?:cambia|cambien|cambiame|modifica|modifiquen|modificame|corrige|corrijan|corrigeme) (?:el|mi) pedido',
  'ya no (?:lo|la|los|las) (?:necesito|necesitamos|quiero|queremos)',
  'mejor que sean',
  'mejor que sea',
  'en vez de',
  'en lugar de',
  'no voy a estar',
  'no estare',
  'no vamos a estar',
  'no estaremos',
  'no hay nadie',
  'reagendar',
  'reagenda',
  'reagendame',
  'reprogramar',
  'reprograma',
  'otro dia',
  'cambiar la fecha',
  'cambiar el dia',
  'postergar',
  'posponer',
  'no lo voy a necesitar',
  'no la voy a necesitar',
  'no los voy a necesitar',
  'no voy a poder recibir',
  'no voy a poder recibirlo',
  'no puedo recibir',
  'no puedo recibirlo',
  'no podre recibir',
  'no me traigan',
  'no traigan',
  'no vengan hoy',
  'me equivoque',
  'nos equivocamos',
  'en vez del',
  'en lugar del',
  // Dejar el reparto o no venir. "No vengan antes de las 12" es una hora, no un cambio: por eso va con el día.
  'dejar de recibir',
  'no quiero recibir',
  'suspendan',
  'suspender',
  'suspende',
  'suspendo',
  'no vengan manana',
  'no pasen hoy',
  'no pasen manana',
);
// "No, mejor 3": cambia lo que acaba de pedir (D121). Con el tamaño ("mejor 3 de 12") es un pedido que reemplaza al
// que estaba a medias.
const MEJOR_CANTIDAD = /\bmejor \d{1,3}\b/;
// "Agrega 1 de 12 a mi pedido": cambia el que ya hizo (D121).
const AGREGAR_AL_PEDIDO =
  /\b(?:agrega|agregar|agregue|agreguen|agregame|agregueme|sumar|suma|sumen|sumame)\b.*\b(?:al|mi|el) (?:pedido|encargo)\b/;
// "Mejor mañana", "pueden venir más tarde": sin nombrar bidones, mueven el pedido que ya tiene.
const OTRO_MOMENTO = new RegExp(
  String.raw`\bmejor (?:manana|pasado manana|el (?:lunes|martes|miercoles|jueves|viernes|sabado)|mas tarde|en la tarde)\b|\b(?:venir|vengan|pasar|pasen|traer|traigan|llegar)\b.*\bmas tarde\b`,
);
const CANCELAR_ES_PAGAR =
  /\b(?:como|donde|cuando)\s+(?:puedo\s+|se\s+|les\s+)?cancel\w*|\bcancel\w*\s+(?:con|en|al|contra|por|cuando|apenas|despues|altiro|el total|todo)\b/g;
// Dejar sin efecto el pedido (no moverlo ni cambiarlo): el bot le pregunta por qué y lo gestiona una persona (D126).
const QUIERE_CANCELAR = palabras(
  'cancelar',
  'cancela',
  'cancelo',
  'cancelen',
  'cancelame',
  // "Mejor cancélalo" (D192): el pronombre pegado al verbo.
  'cancelalo',
  'cancelala',
  'cancelalos',
  'cancelalas',
  'anular',
  'anula',
  'anulo',
  'anulen',
  'ya no quiero',
  'ya no necesito',
  'no quiero el pedido',
  'no lo quiero',
  'no los quiero',
  'no lo voy a necesitar',
  'no la voy a necesitar',
  'no los voy a necesitar',
  'dejar de recibir',
  'no quiero recibir',
  'suspendan',
  'suspender',
  'suspende',
  'suspendo',
  'no me traigan',
  'no traigan',
);
/** true si pide cancelar o dejar sin efecto su pedido ("cancelo en efectivo" es pagar, no cancelar). */
export function quiereCancelar(texto: string): boolean {
  return QUIERE_CANCELAR.test(preparar(texto).replace(CANCELAR_ES_PAGAR, ' '));
}
/** Ya dijo por qué ("cancela mi pedido porque me voy de viaje"): no hace falta preguntárselo. */
export function dioElMotivo(texto: string): boolean {
  return /\b(?:porque|por que|ya que|es que|me voy|nos vamos|viaj\w+|compre|compramos|sobran|me sobra|tengo (?:de )?sobra)\b/.test(
    preparar(texto),
  );
}
const PAGO_EFECTIVO = palabras('efectivo', 'cash', 'en la entrega', 'contra entrega', 'al recibir');
const PAGO_TRANSFERENCIA = palabras('transferencia', 'transfiero', 'transferire', 'por transferir');
const PAGO_TARJETA = palabras('tarjeta', 'redcompra', 'debito', 'maquinita');

const CON_FORMA_DE_PAGO: ReadonlySet<Intencion> = new Set<Intencion>(['pedido', 'repetir_pedido', 'desconocido']);

function formaDePago(t: string): FormaDePagoMencionada | undefined {
  const encontradas = [
    PAGO_EFECTIVO.test(t) ? 'efectivo' : null,
    PAGO_TRANSFERENCIA.test(t) ? 'transferencia' : null,
    PAGO_TARJETA.test(t) ? 'redcompra' : null,
  ].filter((forma): forma is FormaDePagoMencionada => forma !== null);
  return encontradas.length === 1 ? encontradas[0] : undefined; // con dos no está claro: lo ve una persona
}

// "¿Hay un mínimo?" (respuesta 43: no hay). Va antes que el precio: "¿cuánto es el mínimo?" también dice "cuánto es".
const PREGUNTA_MINIMO = palabras(
  'hay minimo',
  'hay un minimo',
  'hay algun minimo',
  'tienen minimo',
  'tienen un minimo',
  'cual es el minimo',
  'cuanto es el minimo',
  'minimo de pedido',
  'minimo de compra',
  'minimo de bidones',
  'minimo de recarga',
  'minimo para pedir',
  'minimo para el despacho',
  'pedido minimo',
  'compra minima',
  'cantidad minima',
  'minimo de envio',
  'minimo de despacho',
  'puedo pedir solo uno',
  'puedo pedir uno solo',
  'puedo pedir solo 1',
  'puedo pedir un solo bidon',
  'se puede pedir solo uno',
  'se puede pedir un solo bidon',
);

// Cómo funcionan los envases (chats reales: "¿no son desechables?", "me tienes que cobrar los envases"). Solo preguntas:
// "quiero devolver 3 envases" es otra cosa (intención envases) y "no tengo envases" dentro de un pedido es carga inicial.
const PREGUNTA_ENVASES = palabras(
  'son retornables',
  'son desechables',
  'es retornable',
  'es desechable',
  'son de ustedes',
  'son de brunen',
  'bidones retornables',
  'tengo que tener bidones',
  'tengo que tener envases',
  'tengo que comprar el envase',
  'tengo que comprar el bidon',
  'tengo que comprar los bidones',
  'tengo que comprar los envases',
  'hay que comprar el envase',
  'hay que comprar los envases',
  'hay que comprar el bidon',
  'hay que comprar los bidones',
  'cobran el envase',
  'cobran los envases',
  'cobran el bidon',
  'cuanto cuesta el envase',
  'cuanto cuesta el bidon vacio',
  'cuanto sale el envase',
  'cuanto vale el envase',
  'precio del envase',
  'precio del bidon vacio',
  // La carga inicial no está en la tabla de recarga: preguntar cuánto cuesta no se contesta con esa tabla.
  'cuanto cuesta la carga inicial',
  'cuanto sale la carga inicial',
  'cuanto vale la carga inicial',
  'cuanto es la carga inicial',
  'cuanto cobran la carga inicial',
  'cuanto cobran por la carga inicial',
  'precio de la carga inicial',
  'valor de la carga inicial',
  'que es la carga inicial',
  'que es carga inicial',
  'como funciona la carga inicial',
  'como funcionan los envases',
  'como funcionan los bidones',
  'como funciona la recarga',
  'si no tengo bidones',
  'si no tengo envases',
  'y si no tengo bidon',
  'y si no tengo envase',
  'no tengo bidones que hago',
  'no tengo envases que hago',
);

const PREGUNTA_PRECIO = palabras(
  'cuanto sale',
  'cuanto salen',
  'cuanto cuesta',
  'cuanto cuestan',
  'cuanto vale',
  'cuanto valen',
  'cuanto es',
  'cuanto seria',
  'cuanto me sale',
  'cuanto cobran',
  // "Me cotizas 3 de 20", "si pidiera 3 de 20 cuánto saldría": preguntan, no piden (exploración con mensajes etiquetados, D149).
  'cotiza',
  'cotizas',
  'cotizar',
  'cotizame',
  'cotizacion',
  'me cotizan',
  'saldria',
  'saldrian',
  'costaria',
  'costarian',
  'valdria',
  'valdrian',
  'precio',
  'precios',
  'valor',
  'valores',
  'tarifa',
  'tarifas',
  'a cuanto',
  'a como',
  'que tamanos',
  'que formatos',
  'que medidas',
  'cobran el despacho',
  'cobran despacho',
  'cobran el envio',
  'cobran envio',
  'cuanto esta el',
  'cuanto esta la',
  'cuanto estan los',
  'cuanto estan las',
  // Preguntando por los tamaños (no "2 bidones chicos porfa", que es un pedido).
  'cuales son los tamanos',
  'tienen bidones chicos',
  'tienen bidones pequenos',
  'tienen mas chicos',
);
// "¿Tienen bidones de 10?": se contesta con la tabla de precios, que dice los tamaños.
const TIENEN_TAMANO = /\b(?:tienen|venden|manejan) (?:(?:bidones|recargas|agua|botellones) )?de (?:5|6|10|12|20)\b/;
const PREGUNTA_HORARIO = palabras(
  'horario',
  'horarios',
  'a que hora',
  'hasta que hora',
  'desde que hora',
  'atienden',
  'abren',
  'cierran',
  'dias de reparto',
  'dias de despacho',
  'dias de entrega',
  'que dias reparten',
  'que dias llegan',
  'que dias despachan',
  'que dias atienden',
  // "Qué hora llegan los 3 de 20" (sin "a"): pregunta por la llegada (exploración con mensajes etiquetados, D149).
  'que hora llega',
  'que hora llegan',
  'que hora vienen',
  'que hora pasan',
  'que hora me traen',
  // "¿Ya viene en camino lo de los 3 de 20?": pregunta por su pedido (en la lista de horario y no en la de entrega, que con
  // bidones nombrados se lee como pedido).
  'viene en camino',
  'vienen en camino',
  'va en camino',
  'van en camino',
  'esta en camino',
  'estan en camino',
  'cuando llega',
  'cuando llegan',
  'cuando entregan',
  'cuando reparten',
  'cuando me pueden traer',
  'trabajan el sabado',
  'trabajan el domingo',
  'trabajan sabado',
  'trabajan domingo',
  'reparten el sabado',
  'reparten el domingo',
  'reparten sabado',
  'reparten domingo',
  'reparten feriados',
  'reparten festivos',
  'trabajan feriados',
  'trabajan festivos',
  'reparten los sabados',
  'reparten los domingos',
  'trabajan los sabados',
  'trabajan los domingos',
  'llegan los sabados',
  'llegan los domingos',
  'llegan sabado',
  'llegan domingo',
  'atendiendo',
  'estan repartiendo',
  'estan despachando',
  'estan trabajando',
  'siguen repartiendo',
  'siguen despachando',
  'siguen atendiendo',
  'disponibilidad para hoy',
  'disponibilidad para manana',
  'disponibilidad hoy',
  'disponibilidad manana',
);
// "¿Trabajan mañana?". Sin "entregan": "me entregan mañana 2 de 20" es un pedido.
const HORARIO_HOY_O_MANANA = new RegExp(
  String.raw`\b(?:reparten|reparte|despachan|despacha|trabajan|atienden|abren|hay reparto|hay despacho)\b.*\b(?:hoy|manana)\b|\b(?:hoy|manana)\b.*\b(?:reparten|despachan|trabajan|atienden|abren|hay reparto|hay despacho)\b`,
);
// "¿Tienen delivery?", "¿hacen despacho a domicilio?": preguntan por las comunas aunque no nombren una.
const ZONA_SIN_COMUNA =
  /\b(?:delivery|hacen (?:despachos?|envios?|repartos?)|(?:despachos?|repartos?|envios?) a domicilio|a que comunas|donde (?:despachan|reparten|entregan)|tienen (?:despacho|reparto|delivery))\b/;
// "despachan los domingos", "hay reparto el sabado", "los feriados reparten?": verbo de reparto y un día, en cualquier orden.
const HORARIO_POR_DIA = new RegExp(
  String.raw`\b(?:reparten|reparte|despachan|despacha|entregan|entrega|trabajan|atienden|abren|hay reparto|hay despacho|hay entrega|hacen reparto|hacen despacho)\b.*\b(?:domingos?|sabados?|feriados?|festivos?|lunes|martes|miercoles|jueves|viernes)\b|\b(?:domingos?|sabados?|feriados?|festivos?|lunes|martes|miercoles|jueves|viernes)\b.*\b(?:reparten|reparte|despachan|despacha|entregan|entrega|trabajan|atienden|abren|hay reparto|hay despacho|hay entrega|hacen reparto|hacen despacho)\b`,
);
const PREGUNTA_PAGO = palabras(
  'como se paga',
  'como pago',
  'como pagar',
  'como puedo pagar',
  'medio de pago',
  'medios de pago',
  'forma de pago',
  'formas de pago',
  'datos de la cuenta',
  'datos para la transferencia',
  'a que cuenta',
  'a donde transfiero',
  'donde transfiero',
  'como transfiero',
  'como le transfiero',
  'como les transfiero',
  'donde le transfiero',
  'le transfiero o',
  'datos de transferencia',
  'datos para transferir',
  'numero de cuenta',
  'cuenta bancaria',
  'aceptan tarjeta',
  'aceptan efectivo',
  'aceptan transferencia',
  'se puede pagar',
  'puedo pagar',
  'como cancelo',
  'como puedo cancelar',
  'como se cancela',
  'donde cancelo',
  'forma de cancelar',
  'se paga al recibir',
  'se cancela al recibir',
  'se paga contra entrega',
  'se cancela contra entrega',
  'cuanto me cobraron',
  'cuanto les debo',
  'cuanto debo',
  'cuanto les pague',
  'cuanto pague',
  'aceptan debito',
  'aceptan credito',
  'reciben tarjeta',
  'reciben debito',
  'tienen maquina',
  'tienen maquinita',
  'tienen redcompra',
  'datos para transferirte',
  'datos para transferirle',
  'datos para depositar',
  'datos bancarios',
  'como hago el pago',
  'como se hace el pago',
  'como realizo el pago',
  'como les pago',
  'como le pago',
  'como te pago',
  'como les puedo pagar',
  'como le puedo pagar',
  'como pagamos',
  'como les pagamos',
  'donde les pago',
  'donde le pago',
  'donde pago',
  'como les cancelo',
  'como le cancelo',
  'donde les cancelo',
  'datos para pagar',
  'datos para el pago',
);
// "¿Se aceptan tarjetas?", "¿reciben transferencias?" (D121).
const ACEPTAN_PAGO = /\b(?:aceptan|reciben) (?:las? )?(?:tarjetas?|debito|credito|efectivo|transferencias?|maquinita)\b/;
// "llegan a", "despachan hasta", "reparten en": solo es pregunta de zona si además hay una comuna.
const VERBO_ZONA = new RegExp(
  String.raw`\b(?:llegan?|despachan?|reparten?|entregan?|cubren|van|hacen (?:despachos?|entregas?|repartos?))\s+(?:a|hasta|en|por|para)\b`,
);
const PALABRA_ZONA = palabras('cobertura', 'zona', 'zonas', 'comunas', 'sector', 'sectores');
const MENCION_PAGO = palabras(
  'transferi',
  'transferimos',
  'transferido',
  'pague',
  'pagamos',
  'pagado',
  'deposite',
  'abone',
  // Chats reales (D103): "acabo de transferir las 2 recargas", "ya le transfiero", "aquí le dejo pago de las dos recargas".
  // "Le transfiero" sin "ya" suele ser una pregunta ("¿a qué cuenta le transfiero?"): no es un aviso de pago (D105).
  'acabo de transferir',
  'acabamos de transferir',
  'ya le transfiero',
  'ya les transfiero',
  'ya te transfiero',
  'le dejo pago',
  'le dejo el pago',
  'les dejo el pago',
  'te dejo el pago',
  'dejo el pago',
  'aqui esta el pago',
  'ahi va el pago',
  'envio el pago',
  'comprobante',
  'voucher',
  'cancele',
  'ya cancele',
  'esta cancelado',
  'ya esta cancelado',
  'hice la transferencia',
  'hecha la transferencia',
  'realice la transferencia',
  'transferencia hecha',
  'transferencia realizada',
  'pago realizado',
  'pago hecho',
  'llego mi transferencia',
  'llego la transferencia',
  'llego mi pago',
  'les llego el pago',
);

// Los saludos largos van antes que "buenas", para que no quede "tardes" suelto.
const SALUDOS = new RegExp(
  String.raw`\b(?:hola+|holi+|ola|alo+|buenas tardes|buenas noches|buenos dias|buen dia|buenas|wenas?|que tal|hey|saludos|estimad[oa]s?|como estan|como esta|como andan|todo bien|hay alguien)\b`,
  'g',
);
// "Hola buenas, disculpen la demora" (chats reales, D103) sigue siendo solo un saludo; "hola, una consulta" también (D121;
// "una" ya llega como "1").
const RELLENO = new RegExp(
  String.raw`\b(?:por ?fa(?:vor)?|x ?fa(?:vor)?|porfis|amigos?|amigas?|equipo|brunen|a todos|todos|(?:disculpen?|disculpa|perdon|perdona|perdonen) (?:la|por la) demora|(?:tengo )?(?:1 )?(?:consulta|pregunta|duda)|(?:queria|quisiera) consultar)\b`,
  'g',
);

// Mensajes que solo cierran la conversación: no se responden (cada respuesta gasta el cupo gratis).
const PALABRAS_CIERRE = new RegExp(
  String.raw`\b(?:que (?:lo )?pasen? (?:(?:muy )?(?:bien|lindo|bonito)|(?:1 )?(?:muy )?(?:linda|hermosa|bonita|buena|feliz) (?:navidad|nochebuena|noche buena|semana|noche|tarde))|(?:1 )?(?:muy )?(?:linda|hermosa|bonita|buena|feliz) (?:navidad|nochebuena|noche buena)|un abrazo|1 abrazo|bendiciones|igualmente|(?:para|a) (?:ustedes|todos|todo el equipo|todo el|ud|uds|ti|toda la familia|la familia|su familia)|feliz (?:navidad|a[nñ]o(?: nuevo)?)|felices fiestas|(?:y )?prospero a[nñ]o(?: nuevo)?|muchas|mil|gracias|ok+|okey|oka|listo|dale|perfecto|vale|genial|excelente|bacan|buenisimo|super|ya|de acuerdo|entendido|recibido|recibidas?|recibidos|nada mas|eso es todo|eso seria todo|eso nomas|por todo|saludos|si|no hay problema|sin problema|recargas recibidas|po|sipo|sip|yapo|ja(?:ja)+|je(?:je)+|jiji|nos vemos|chao+|chau|adios|hasta luego|hasta pronto|que (?:este|estes|esten) bien|buen finde|buen fin de semana|buena semana|igualmente|un abrazo|que tengas?n?|bonito dia|lindo dia|(?:quedo|quedamos) atent[oa]s?|esperare|(?:los|las|te|les) espero)\b`,
  'g',
);
// "Gracias!! ya llegó", "ya los recibí, muchas gracias" (D164). Con "?" está preguntando: no se usa.
const LLEGO_BIEN =
  /\b(?:(?:recien|ya|me|nos) )*(?:(?:(?:lo|los|la|las) )?recibi(?:mos)?|llego|llegaron)(?: (?:todo|todos|bien|perfecto|conforme|(?:el|mi|los|las|mis) (?:pedido|agua|bidon|bidones|recarga|recargas)))*\b/g;
const CIERRA_CON_GRACIAS =
  /\b(?:ya llego todo|ya llego el pedido|me llego el pedido|llego todo bien|llego todo|1000|por el agua|por las recargas|por los bidones|por el servicio|por la atencion|por la rapidez|por la ayuda|por avisar|por la respuesta)\b/g;
// "No, muchas gracias", "por ahora no, gracias": rechazar no pide respuesta.
const NO_GRACIAS =
  /^(?:hola )?(?:(?:por ahora|por el momento) )?no(?: (?:por ahora|por el momento|mas|nada mas))?(?: muchas)? gracias(?: por ahora)?$/;
// Un mensaje que es solo un visto bueno ("👍", "🙏"), con o sin tono de piel.
const SOLO_EMOJI_AMABLE = /^(?:\s|👍|👌|🙏|✅|🙌|👏|🤝|😊|☺|😀|😃|😄|🙂|❤|💙|🫶|\p{Emoji_Modifier}|\uFE0F|\u200D)+$/u;
/** Un pulgar arriba o parecido: a "¿te mandamos lo de siempre?" vale como sí (D121). */
export const esVistoBueno = (texto: string): boolean => /^(?:\s|👍|👌|✅|🙌|\p{Emoji_Modifier}|\uFE0F)+$/u.test(texto) && /\S/.test(texto);

/** "Buenas, 4 para el jueves", "para mañana 3" (D176): sin verbo, pero no dice nada más que cuántos y qué día. */
const CUANTOS_Y_QUE_DIA = new RegExp(
  String.raw`^(?:(?:y|ya|ok|dale|bueno|entonces|perfecto|listo) )*(?:otr[oa]s )?(?:(${CUANTOS})(?: mas)? (?:para |pa )(?:${DIA_DICHO}|el \d{1,2})|(?:para |pa )?(?:hoy|pasado ma[nñ]ana|ma[nñ]ana) ([1-9])|(?:(?:agregame|agregale|agrega|sumame|sumale) )?([1-9]) (?:mas|extra|adicional|adicionales))$`,
);
/** "Y agrégame uno de 12", "también 2 de 20", "otros 3" (D181): lo suma a lo que ya pidió. */
const QUIERE_AGREGAR = /^(?:y|\+) |\b(?:agreg[a-z]*|sum(?:a|ale|ame|en|enle|enme)|a[nñ]ad[a-z]*|ademas|tambien|otr[oa]s? \d|\d{1,2} mas)\b/;
export const quiereAgregar = (texto: string): boolean => QUIERE_AGREGAR.test(preparar(texto).trim());
/** "2 para mañana porque trabajo" (D198): la explicación no cambia el pedido. Con un número adentro se deja: puede decir algo. */
function sinElPorque(t: string): string {
  const inicio = /(?:^| )(?:porque|ya que|es que|xq|pq) /.exec(t)?.index;
  return inicio === undefined || /\d/.test(t.slice(inicio)) ? t : t.slice(0, inicio);
}
function cuantosYQueDia(texto: string): string | undefined {
  // "2 para el miércoles, dejar en conserjería" (D181): si lo demás es solo una indicación o una cortesía, vale la primera parte.
  const [primera = '', ...resto] = texto.split(/[,;\n]+/);
  const loDemas = preparar(resto.join(' '));
  const soloCortesia = loDemas.trim() === '' || INDICACION_CLARA.test(loDemas) || esSoloCierre(loDemas);
  const t = sinElPorque(preparar(soloCortesia ? primera : texto));
  const solo = t
    .replace(HORARIOS_DICHOS, ' ')
    .replace(/\b(?:pero|ojala|si se puede|si pueden|si es posible)\b/g, ' ')
    .replace(SALUDOS, ' ')
    .replace(RELLENO, ' ')
    .replace(/[?/!.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const partes = CUANTOS_Y_QUE_DIA.exec(solo);
  return partes?.[1] ?? partes?.[2] ?? partes?.[3];
}

/** "Disculpen la demora", sin nada más (46e): es una cortesía, no espera respuesta. Con un saludo delante es un saludo (D103). */
const SOLO_UNA_DISCULPA =
  /^(?:disculp[a-z]*|perdon[a-z]*|lo siento)(?: por)? (?:la |el |mi )?(?:demora|tardanza|atraso|retraso)(?: en (?:contestar|responder|escribir))?[^a-z0-9]*$/;

function esSoloSaludo(t: string): boolean {
  const sinSaludo = t.replace(SALUDOS, ' ');
  return sinSaludo !== t && sinSaludo.replace(RELLENO, ' ').replace(/[\s?/]+/g, '') === '';
}

/** "Ok, gracias", y también con saludo delante: "Hola, buenos días! Ok, gracias" (chats reales, D103). */
function esSoloCierre(t: string): boolean {
  if (
    NO_GRACIAS.test(
      t
        .replace(/[?/!.]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
  )
    return true;
  if (/^(?:por ?fa(?:vor)?|x ?fa(?:vor)?|porfis)[ .!]*$/.test(t.trim())) return true; // completa el mensaje anterior (D181)
  const sinSaludo = t.replace(SALUDOS, ' ').replace(RELLENO, ' ');
  // Con un "gracias", avisar que llegó o agradecer el agua también cierra.
  const conAgradecimiento = /\bgracias\b/.test(t) ? sinSaludo.replace(CIERRA_CON_GRACIAS, ' ') : sinSaludo;
  const sinAviso = /\bgracias\b/.test(t) && !t.includes('?') ? conAgradecimiento.replace(LLEGO_BIEN, ' ') : conAgradecimiento;
  return /[a-z0-9]/.test(sinSaludo) && sinAviso.replace(PALABRAS_CIERRE, ' ').replace(/[\s?/!.,]+/g, '') === '';
}

// "¿Tengo que devolver el envase?" es una duda. "Tengo que devolver 2 envases" o "..., ¿pueden pasar?" es un retiro: si se
// contestara como pregunta, no quedaría aviso para que una persona lo agende.
const DUDA_DE_DEVOLUCION = palabras('tengo que devolver', 'hay que devolver', 'debo devolver');
const PIDE_QUE_PASEN = palabras('pasar', 'pasan', 'pasen', 'retirar', 'retiran', 'retiren', 'buscar', 'buscan', 'venir', 'vienen');
const esDudaDeDevolucion = (t: string): boolean =>
  DUDA_DE_DEVOLUCION.test(t) && t.includes('?') && !/\d/.test(t) && !PIDE_QUE_PASEN.test(t);

// "Recibimos de 10 a 15" (P12): sin "?", el cliente avisa a qué hora recibe; no
// pregunta el horario de reparto. Lo ve una persona (principio 4) en vez de contestarle el horario del negocio.
const RANGO_HORARIO = /\b(?:de|desde|entre) (?:las )?\d{1,2}(?:[:.]\d{2})? ?(?:hrs?|am|pm)? (?:a|y|hasta) (?:las )?\d{1,2}(?:[:.]\d{2})?\b/;
const avisaSuHorario = (t: string): boolean => !t.includes('?') && RANGO_HORARIO.test(t);

// "¿Para hoy se puede?", "¿alcanzo para hoy?", "¿llega hoy?", "¿cuánto se demoran?" (D127): quiere saber cuándo le pueden
// entregar si pide ahora. Sin bidones nombrados (con ellos es un pedido) y sin "reparten/despachan" (eso es el horario).
const UN_DIA_DE_LA_SEMANA = '(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)';
// "¿Van a repartir el 24?", "¿trabajan en Navidad?", "¿el viernes atienden?" (D198): pregunta por un día y se le contesta ese día,
// no el horario general.
const DIA_PREGUNTADO = String.raw`(?:hoy|pasado manana|manana|${UN_DIA_DE_LA_SEMANA}|\d{1,2}|navidad|nochebuena|noche buena|ano nuevo)`;
const REPARTIR =
  '(?:(?:van|va) a )?(?:repartir|reparten|reparte|trabajar|trabajan|atender|atienden|despachar|despachan|abrir|abren)|(?:hay|habra|tendran|van a tener) (?:reparto|despacho|entregas?|atencion)';
const PREGUNTA_POR_UN_DIA = new RegExp(
  String.raw`\b(?:${REPARTIR}) (?:(?:para|pa|en|el|este|dia|la|vispera|de) ){0,4}${DIA_PREGUNTADO}\b|\b(?:para|en|el|este) (?:dia )?${DIA_PREGUNTADO} (?:${REPARTIR})\b`,
);
const FIESTAS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:nochebuena|noche buena|vispera de navidad)\b/, '24 de diciembre'],
  [/\bnavidad\b/, '25 de diciembre'],
  [/\bvispera de ano nuevo\b/, '31 de diciembre'],
  [/\bano nuevo\b/, '1 de enero'],
];
/** El día por el que pregunta, como texto, o null si no pregunta por un día. */
function diaPorElQuePregunta(texto: string, t: string): string | null {
  if (!PREGUNTA_POR_UN_DIA.test(t)) return null;
  return FIESTAS.find(([nombre]) => nombre.test(t))?.[1] ?? extraerFecha(texto) ?? null;
}

const PREGUNTA_ENTREGA = new RegExp(
  String.raw`\b(?:${[
    String.raw`(?:se )?puede(?:n)? (?:para|pa) (?:hoy|manana)`,
    String.raw`(?:para|pa) (?:hoy|manana) (?:se puede|aun|todavia|sera posible|hay)`,
    String.raw`(?:se )?puede(?:n)? (?:ser )?(?:(?:para|pa) )?(?:el )?${UN_DIA_DE_LA_SEMANA}`,
    String.raw`(?:para |pa )?el ${UN_DIA_DE_LA_SEMANA} (?:se puede|pueden|sera posible|atienden|reparten)`,
    String.raw`(?:trabajan|atienden|reparten|despachan|entregan|(?:hay|habra) (?:reparto|despacho|entregas?)) (?:para )?el \d{1,2}`,
    String.raw`alcanzo|alcanzamos|alcanza(?:n)? (?:para|pa)`,
    String.raw`(?:aun|todavia) (?:alcanzo|se puede|puedo pedir|estoy a tiempo|llego)`,
    String.raw`a tiempo (?:para|pa) (?:hoy|manana)`,
    String.raw`(?:llega|llegan|llegaria|llegarian) hoy`,
    String.raw`cuanto (?:se )?(?:demora|demoran|tarda|tardan|demoraria|tardaria)(?: en (?:llegar|traer|entregar|despachar|llevar))?`,
    String.raw`cuando (?:me )?(?:lo |los )?(?:pueden |podrian |podran )?(?:traer|entregar|llevar|mandar)`,
  ].join('|')})\b`,
);

// Lo que dice sobre la hora a la que quiere recibir (D127): el despacho es todo el día, así que una persona confirma si se puede.
const PREFERENCIA_HORARIO = new RegExp(
  String.raw`\b(?:${[
    String.raw`(?:en|por|durante|de) la (?:manana|tarde|noche)`,
    String.raw`tempranito|temprano`,
    String.raw`medio ?dia`,
    // Solo "de las N": "después del 20" es un día, no una hora.
    String.raw`(?:antes|despues) de las \d{1,2}(?:[:.]\d{2})?(?: ?(?:hrs?|horas|am|pm))?`,
    String.raw`(?:a|desde|hasta) las \d{1,2}(?:[:.]\d{2})?(?: ?(?:hrs?|horas|am|pm))?`,
    String.raw`entre las \d{1,2}(?:[:.]\d{2})?(?: ?(?:y|a) ?(?:las )?\d{1,2}(?:[:.]\d{2})?)?`,
    String.raw`de las \d{1,2}(?:[:.]\d{2})? a las \d{1,2}(?:[:.]\d{2})?`,
    // Chats reales (P16): "recuerdo horario de 9 a 14:00 hrs". Sin "las", solo con "horario" delante o "hrs" al final: "de 20 a Las Condes" no es una hora.
    String.raw`horario (?:de )?\d{1,2}(?:[:.]\d{2})?(?: ?(?:hrs?|horas))? (?:a|y|-) \d{1,2}(?:[:.]\d{2})?(?: ?(?:hrs?|horas))?`,
    String.raw`de \d{1,2}(?:[:.]\d{2})?(?: ?(?:hrs?|horas))? a \d{1,2}(?:[:.]\d{2})? ?(?:hrs?|horas)`,
    String.raw`(?:a la hora de|despues de|despues del) almuerzo`,
  ].join('|')})\b`,
);

/** Todas las menciones de hora de un mensaje, para quitarlas ("2 para mañana después de las 3" es "2 para mañana", D198). */
const HORARIOS_DICHOS = new RegExp(PREFERENCIA_HORARIO.source, 'g');

/** "en la tarde", "después de las 5", "temprano": la hora que pidió, tal como la dijo. undefined si no pidió ninguna. */
export function preferenciaDeHorario(texto: string): string | undefined {
  // El texto ya viene sin tildes; se le devuelven a las dos palabras que más se ven.
  return PREFERENCIA_HORARIO.exec(preparar(texto))?.[0]
    .trim()
    .replace(/\bmanana\b/g, 'mañana')
    .replace(/\bdespues\b/g, 'después');
}

// Cantidades que el cliente dejó a elegir o corrigió en el mismo mensaje (D148): "2 o 3 de 20", "de 2 a 3 bidones", "entre 2 y 3",
// "2-3 de 20", "2/3 de 20", dos pedidos alternativos ("2 de 20 o 3 de 12") o "no quiero 2, quiero 3". El intérprete se queda con
// una, pero elegir por el cliente es adivinar. Sobre el texto ya con cifras ("dos o tres" → "2 o 3"). Cada pieza tiene largo
// acotado: no hay retroceso que se dispare.
// "5 o 6" no es una cantidad a elegir si es el número de un departamento ("depto 12 o 13") o los vacíos que tiene ("tengo 5 o 6
// vacíos"): lo primero se descarta mirando la palabra de antes, lo segundo la de después.
const CANTIDADES_A_ELEGIR = new RegExp(
  [
    String.raw`(?<!\b(?:depto|dpto|departamento|depart|piso|casa|oficina|torre|block|bloque|parcela|lote|numero|nro) )\b\d{1,3} o \d{1,3}\b(?! (?:(?:bidones?|botellones?) )?(?:vacios|vacias|envases))`,
    String.raw`\b\d{1,3} a \d{1,3} (?:bidon\w*|de \d)`,
    // "2 de 20, si puedes 3": otro número "si se puede", después de una cantidad ya dicha (sin ella, "si puedes, 2 de 20" es solo
    // cortesía: el texto preparado ya no tiene la coma). No cuenta si el número es una hora o un tiempo ("si puedes 5 minutos antes").
    // La cantidad dicha puede ser "2 de 20", "2 bidones", "4x20", "8 recargas" o "6 botellones" (exploración con mensajes etiquetados).
    String.raw`\b\d{1,3}(?: ?x ?\d{1,2}| (?:de \d{1,2}|(?:bidon|botellon|recarga|envase)\w*))\b[a-z0-9 ]{0,80}?\bsi (?:puedes|pueden|se puede|alcanza|alcanzan) \d{1,3}\b(?! (?:min|minutos|hora|horas|hrs|hs|pm|am|de la|en la|a la|a las|en punto))`,
    String.raw`\bentre \d{1,3} y \d{1,3}\b`,
    String.raw`\b\d{1,3}\/\d{1,3} (?:bidon\w*|de \d)`,
  ].join('|'),
);
// "no quiero 2 de 20, quiero 3", "no, 3 de 20", "2 de 20, no 3", o avisos de que se corrige ("quise decir 3", "me equivoqué").
const CANTIDAD_CORREGIDA =
  /\bno (?:(?:quiero|queria|necesito|necesitaba|pedi|pido|dije|son|es|eran|era|seria|serian|me|manden|mandes|traigan|traigas) ){0,2}\d{1,3}\b|\b(?:quise decir|me equivoque|me confundi|corrijo|mejor dicho)\b/;
// En WhatsApp un error se corrige con un asterisco: "*4", "miércoles*" (D181). "*3 de 20*" es negrita.
// Sin expresión regular a propósito (D194): con miles de espacios tardaba medio segundo, y el plan gratis da 10 ms por mensaje.
const MAXIMO_DE_UNA_CORRECCION = 62;
function esUnaCorreccion(linea: string): boolean {
  const l = linea.trim();
  const unSoloAsterisco = l.indexOf('*') === l.lastIndexOf('*') && (l.startsWith('*') || l.endsWith('*'));
  return l.length > 1 && l.length <= MAXIMO_DE_UNA_CORRECCION && unSoloAsterisco;
}
const corrigeConAsterisco = (texto: string): boolean => !texto.trim().includes('\n') && esUnaCorreccion(texto);
/** La corrección llegó junto con el pedido, en otra línea ("3 de 20\n*4"): solo si trae un número. */
const corrigeEnOtraLinea = (texto: string): boolean =>
  texto
    .split('\n')
    .slice(1)
    .some((linea) => /^\*?\s?\d/.test(linea.trim()) && esUnaCorreccion(linea));
/** "Perdón, de 12", "digo 4", "no, déjalo en 2": habla de lo que ya pidió. */
const CORRIGE_LO_PEDIDO =
  /^(?:no[, ]+)?(?:(?:perdon|ups|uy|digo|corrijo|quise decir|me equivoque)[, ]+(?:(?:eran?|son|es|digo|quise decir|mejor|quiero) )*(?:de )?\d|dej(?:a|e|en|emos)(?:lo|la|los|las) en \d)/;
// El guion ("2-3 de 20") se mira en el texto original: al normalizar se vuelve un espacio y "2 de 20 3 de 12" se confundiría con un rango.
const RANGO_CON_GUION = /\b\d{1,3} ?[-–—] ?\d{1,3} (?:bidon\w*|de \d)/i;

// "Bidón de 20: 3", "bidones de 20 litros, 4": el número que sigue al tamaño son los bidones, pero el intérprete lee "bidón de 20"
// como uno y se confirmaría con la cantidad equivocada (exploración con variantes de escritura, D151). Se mira con su puntuación
// (al normalizar se pierde). No cuenta si ese número es de otra cosa: una fecha, una hora, un piso, los vacíos u otro pedido
// ("2 bidones de 20, 3 bidones de 12" son dos ítems, no una cantidad después del tamaño).
const NUMERO_TRAS_EL_TAMANO =
  /\b(?:bidon|botellon|recarga|garrafa|garrafon|agua)\w* (?:de )?(?:10|12|20)(?: ?(?:l|lt|lts|lit|lits|ltr|ltrs|litros?)\b\.?)? ?[:;,-] ?(?:[2-9]|\d{2,3}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b(?! ?(?:de |pm|am|hrs?\b|horas?\b|min|minutos|\/|\.\d|:)| (?:\w+ )?(?:vacios|vacias|envases)| (?:bidon|botellon|recarga|garrafa|garrafon|agua|unidad|ud)\w*)/;

/** true si un número viene justo después del tamaño ("bidón de 20: 3"): el bot no sabe si son 3 bidones, así que lo ve una persona. */
export function cantidadDespuesDelTamano(texto: string): boolean {
  return NUMERO_TRAS_EL_TAMANO.test(texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
}

/** true si el mensaje deja la cantidad (o un pedido entero) por elegir entre dos, o la corrige: el bot no adivina cuál vale. */
export function cantidadSinDecidir(texto: string): boolean {
  if (corrigeEnOtraLinea(texto)) return true;
  const t = preparar(texto);
  return CANTIDADES_A_ELEGIR.test(t) || CANTIDAD_CORREGIDA.test(t) || RANGO_CON_GUION.test(texto);
}

// El día que dejó a elegir entre dos ("el viernes o sábado", "mañana o pasado mañana"): el intérprete se queda con el primero y
// el bot lo confirmaría. No cuenta si lo descarta ("no puedo lunes o martes", "sábado o domingo no estoy"). Hueco de D148.
const UN_DIA = String.raw`(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|pasado manana)`;
const DIA_A_ELEGIR = new RegExp(
  String.raw`(?<!\b(?:no|ni|menos|excepto|salvo|sin)(?: [a-z]+){0,3} )\b${UN_DIA} o (?:el )?${UN_DIA}\b(?! no\b)`,
);

/** El día que dejó por elegir ("viernes o sábado"); null si no hay dos días alternativos. */
export function diaPorElegir(texto: string): string | null {
  const frase = DIA_A_ELEGIR.exec(preparar(texto))?.[0];
  return (
    frase
      ?.replace(/\bmanana\b/g, 'mañana')
      .replace(/\bsabado\b/g, 'sábado')
      .replace(/\bmiercoles\b/g, 'miércoles') ?? null
  );
}

// Lo que alguien puede pedir además de los bidones y el bot ni vende ni sabe tomar (D148). Lista cerrada y corta: una palabra que
// también sea de otra cosa ("llave", "base", "botella") daría avisos de más.
const OTRO_PRODUCTO =
  /\b(?:dispensador(?:es|a|as)?|dispenser|despachador(?:es)?|surtidor(?:es)?|bombas?|grifos?|enfriador(?:es)?|vasos?|hielo|tapas?|sachets?)\b/g;
// Lo que va justo antes de la palabra cuando la está pidiendo: "2 de 20 y un dispensador", "… con 3 vasos", "… más tapas".
// El texto ya viene con "un" como "1", y sin comas.
const SUMA_OTRO_PRODUCTO = /\b(?:y|con|mas|sumale|agrega)(?: (?:tambien|ademas))? (?:\d{1,3} )?$/;

/**
 * La palabra de lo que pidió además y no es un bidón ("dispensador", "tapas"); null si no hay. Solo cuenta si lo pide: con un
 * verbo de pedir en la misma frase o sumado a lo anterior con "y", "con" o "más". "El dispensador ya está instalado" o "tengo un
 * dispensador" lo nombran sin pedirlo (revisión de D148).
 */
export function otroProductoPedido(texto: string): string | null {
  // Se mira frase por frase, como la de los vacíos: el texto ya preparado no tiene comas. Un mensaje largo no se separa (CPU).
  const frases = texto.length <= MAXIMO_PARA_SEPARAR ? texto.split(/[,;.\n]+/) : [texto];
  for (const frase of frases) {
    const t = preparar(frase);
    for (const m of t.matchAll(OTRO_PRODUCTO)) {
      const antes = t.slice(Math.max(0, m.index - 80), m.index);
      if (SUMA_OTRO_PRODUCTO.test(antes) || VERBO_PEDIDO.test(antes)) return m[0];
    }
  }
  return null;
}

// Indicaciones para el repartidor dentro del pedido (D127): el timbre, la conserjería, llamar al llegar, el perro.
const INDICACION_DE_ENTREGA =
  /\b(?:timbre|conserjeria|conserje|porteria|portero|citofono|reja|porton|llamen|llamar|llame|toquen|toque|golpeen|avisen|avisar al llegar|dejen|dejar (?:en|con|afuera|abajo)|dejelo|dejenlo|perro|guardia|recepcion)\b/;

/**
 * La frase del mensaje que trae una indicación de entrega ("toquen el timbre", "déjenlo en conserjería"), sin el resto del
 * pedido (D145: antes se guardaba el mensaje entero y alargaba la nota de cada parada). null si no hay ninguna.
 */
export function indicacionDeEntrega(texto: string): string | null {
  const frases = texto
    .split(/[,;.\n]+/)
    .map((frase) => frase.replace(/\s+/g, ' ').trim())
    .filter((frase) => frase !== '' && INDICACION_DE_ENTREGA.test(preparar(frase)));
  return frases.length > 0 ? frases.join('. ').slice(0, 160) : null;
}

const INDICACION_CLARA =
  /\b(?:timbre|conserjeria|conserje|porteria|citofono|toquen|toque|golpeen|recepcion|(?:avis|llam)[a-z]+ (?:al llegar|cuando lleguen?|antes de llegar)|dej[a-z]* (?:(?:en|con) (?!\d|1\b)|afuera|abajo))/;
/** "Quiero hablar con una persona", "¿me pueden llamar?" (D181). */
const PIDE_UNA_PERSONA =
  /\b(?:hablar|conversar|comunicarme|contactarme) con (?:1 |una |un |la |el |alguien|algun|ustedes)|\bme (?:puede|pueden|podrian|podria) (?:llamar|contactar)\b|\bllamenme\b|\bcontactenme\b/;
export const pideUnaPersona = (texto: string): boolean => PIDE_UNA_PERSONA.test(preparar(texto));

// Después de pedir que cancelen (D198): "ya perdona, sí los quiero", "no lo canceles", "mejor déjalo igual".
const SE_ARREPINTIO =
  /\b(?:(?:si|igual|mejor) (?:lo|los|la|las) (?:quiero|queremos|necesito|necesitamos|mantengo|dejo)|no (?:lo |los |la |las )?cancel(?:es|en|e|emos)|(?:deja|dejen|manten|mantengan)l[oa]s? (?:igual|nomas|no mas|como estaban?|tal cual)|(?:si|igual) (?:manda|manden|mandame|mandenme|traigan|traiganme|trae|traeme)l[oa]s?|olvid[a-z]{1,4} la cancelacion)\b/;
/** Pidió cancelar y ahora dice que sí quiere su pedido. */
export const seArrepintioDeCancelar = (texto: string): boolean => SE_ARREPINTIO.test(preparar(texto));

const PIDE_BORRAR =
  /\b(?:borr(?:a|e|en|ar|ame|enme)|elimin(?:a|e|en|ar|ame|enme)|saquen|saquenme|saca|sacar|sacame|quiten|quitenme) (?:(?:por favor|de|mi|mis|su|sus|el|los|la|este|todos|todo|tu|tus) ){0,3}(?:numeros?|datos|telefonos?|contactos?|listas?|registros?)\b|\bno me (?:escriban|escribas|escriba|llamen|contacten) (?:nunca )?mas\b|\b(?:no me manden mas|dejen de mandarme) (?:mensajes|publicidad)\b|\bdejen de (?:escribirme|llamarme|contactarme)\b/;
/** "Borren mi número", "no me escriban más" (D198): es un derecho suyo y lo hace una persona desde su ficha. */
export const pideBorrarSusDatos = (texto: string): boolean => PIDE_BORRAR.test(preparar(texto));

const SE_REPITE = new RegExp(
  String.raw`\b(?:todas las semanas|cada semana|semanalmente|cada mes|todos los meses|mensualmente|quincenal(?:mente)?|(?:todos los|cada) (?:${UN_DIA_DE_LA_SEMANA}|sabados|domingos)|cada \d{1,2} (?:dias|semanas)|\d (?:vez|veces) (?:a la|por|al) (?:semana|mes))\b`,
);
/** "3 todos los miércoles", "2 cada 15 días" (D198): quiere un pedido fijo (D59), no uno solo. */
export const pideQueSeRepita = (texto: string): boolean => SE_REPITE.test(preparar(texto));

/** "¿Cuánto sale si no tengo envase?" (D198): la tabla de recargas no es lo que va a pagar. */
export const preguntaSinEnvase = (texto: string): boolean =>
  /\b(?:no (?:tengo|tenemos)|sin) (?:los |el |ningun )?(?:envases?|bidon|bidones|botellon|botellones)\b(?! vaci)/.test(preparar(texto));
/**
 * Un mensaje que es solo una indicación para la entrega (D181). Con una pregunta no, y si además avisa un cambio ("no voy a
 * estar") solo cuando dice dónde dejarlo. null si no lo es.
 */
export function indicacionSuelta(texto: string, intencion: Intencion): string | null {
  const t = preparar(texto);
  if (texto.length > 160 || t.includes('?') || !INDICACION_CLARA.test(t) || /\bvaci|\benvases?\b/.test(t)) return null;
  const diceDonde = /\bdej[a-z]* (?:(?:en|con) (?!\d)|afuera|abajo)/.test(t);
  if (intencion !== 'desconocido' && !(intencion === 'cambio' && diceDonde && !quiereCancelar(texto))) return null;
  return texto.replace(/\s+/g, ' ').trim();
}

/** true si el mensaje trae una indicación de entrega. */
export const indicacionesDeEntrega = (texto: string): boolean => indicacionDeEntrega(texto) !== null;

// "Pedí 3 y me llegaron 2" (D145, descubierto al documentar con P17): llegó menos de lo que pidió, y eso es un reclamo.
const LLEGARON_MENOS =
  /\bpedi (\d{1,3}) (?:bidones |recargas |de \d{1,2} )?y (?:me )?(?:llegaron|llego|trajeron|dejaron|vinieron|entregaron) (\d{1,3})\b/;
function llegoMenosDeLoPedido(t: string): boolean {
  const m = LLEGARON_MENOS.exec(t);
  return m !== null && Number(m[2]) < Number(m[1]);
}

/** "¿Y el envase?", "¿el envase se paga aparte?" (D181). */
const POR_EL_ENVASE =
  /^(?:(?:hola|ya|ok|y) )*(?:el|los) (?:envases?|bidon vacio|bidones vacios)(?: (?:tambien|aparte|se|paga|pagan|compra|compran|cobra|cobran|tiene costo|viene|vienen|incluido|incluidos|esta|estan))* ?\?/;
/** Lo primero que escribe quien no conoce el servicio (D181). Sin nada después: "información de mi pedido" es otra cosa. */
const PIDE_INFORMACION = new RegExp(
  String.raw`(?:\bcomo (?:funciona|funcionan|es el servicio|trabajan)|\b(?:mas )?(?:info|informacion)|\bme recomendaron (?:su|el|esta) (?:agua|servicio)|\bme (?:hablaron|contaron) de (?:ustedes|su agua))(?: (?:por favor|porfa|porfavor|gracias|esto|el servicio|del servicio|de su servicio|de los precios|de precios))*[ ?!.]*$`,
);

function tipoDePregunta(t: string, hayComuna: boolean): TipoPregunta | undefined {
  if ((hayComuna && VERBO_ZONA.test(t)) || PALABRA_ZONA.test(t)) return 'zona';
  if (PREGUNTA_MINIMO.test(t)) return 'minimo';
  if (PREGUNTA_ENVASES.test(t) || POR_EL_ENVASE.test(t) || esDudaDeDevolucion(t)) return 'envases';
  if (PIDE_INFORMACION.test(t)) return 'informacion';
  if (PREGUNTA_PRECIO.test(t) || TIENEN_TAMANO.test(t)) return 'precio';
  if ((PREGUNTA_HORARIO.test(t) || HORARIO_POR_DIA.test(t)) && !avisaSuHorario(t)) return 'horario';
  if (PREGUNTA_ENTREGA.test(t)) return 'entrega';
  if (PREGUNTA_PAGO.test(t) || ACEPTAN_PAGO.test(t)) return 'pago';
  return undefined;
}

// Dónde empieza lo que dice de los vacíos: "los vacíos…", "mis envases…", un verbo de lo que tiene o deja, o un "vacíos" suelto
// ("3 de 20 pago efectivo vacíos en conserjería"). Un "vacíos" pegado a los bidones ("2 de 20 vacíos", "2 bidones vacíos") no
// empieza nada: son los bidones que devuelve.
const COMIENZO_DE_LOS_VACIOS =
  /\b(?:(?:los|las|mis|sus|nuestros|nuestras|esos|esas) (?:(?:\d{1,2}|bidones|envases) )*(?:vacios|vacias|envases)|(?:tengo|tenemos|dejo|deje|dejamos|cambio|cambiamos|retiren|retirar|retiran|llevense|se llevan|me quedan|quedan|quedaron|devolver)|(?<!\b(?:10|12|20|bidones?|botellones?|litros?|lts?|\d{1,3}) )(?:vacios?|vacias?))\b/;

/**
 * "2 de 20, tengo los vacíos" (D121): las partes del mensaje que piden sin hablar de vacíos. Sin esto, la frase de los
 * vacíos convertía todo en una devolución y el pedido se perdía.
 */
function itemsAparteDeLosVacios(texto: string): ItemInterpretado[] {
  const partes = texto.split(SEPARADORES).flatMap((parte) => {
    const t = preparar(parte);
    // Sin coma ("hola 2 de 20 los vacíos los dejé en conserjería"), la parte de los vacíos empieza donde dice "los vacíos",
    // "tengo" o "dejo": lo que está antes es el pedido (D148).
    const inicio = COMIENZO_DE_LOS_VACIOS.exec(t)?.index ?? t.length;
    // Y si el pedido viene después ("hola tengo 3 vacíos mándame 3 de 20"), se busca desde el verbo de pedir (revisión de D148).
    const verbo = VERBO_PEDIDO.exec(t.slice(inicio));
    const candidatas = [t.slice(0, inicio), ...(verbo ? [t.slice(inicio + verbo.index)] : [])];
    const pedido = candidatas.find((c) => !DEVOLUCION.test(c) && !DE_LO_QUE_TIENE.test(c) && extraerItems(c).length > 0);
    return pedido === undefined ? [] : [pedido];
  });
  return partes.length > 0 ? extraerItems(partes.join(', ')) : [];
}

export function accionDePedido(items: readonly ItemInterpretado[]): AccionSugerida | undefined {
  if (items.length === 0) return 'preguntar_pedido';
  if (items.some((item) => item.tipo === 'no_especificado')) return 'preguntar_tipo';
  if (items.some((item) => item.cantidad === null)) return 'preguntar_cantidad';
  return undefined;
}

/**
 * Avisa que dejó los vacíos listos para retirar (D103, chats reales): "Bidones quedaron en conserjería", "ya están en
 * conserjería". No es un pedido: el repartidor los retira (regla 5). Sin cantidad ni tamaño, para no confundirlo con
 * "déjeme 2 de 20 en conserjería".
 */
const VACIOS_LISTOS = new RegExp(
  String.raw`\b(?:(?:los )?(?:bidones|envases|vacios) (?:quedaron|estan|los deje|deje|dejamos)|(?:ya )?(?:quedaron|estan|los deje|los dejamos)) (?:en (?:la )?(?:conserjeria|porteria|recepcion)|afuera)\b`,
);

/**
 * "5 para Las Condes", "4 Ñuñoa", "y 6 vitacura" (chats reales, D103): clientes con varios locales que piden solo la
 * cantidad y para dónde. Es un pedido sin tamaño. Exige "para" o una comuna, para no confundir "5 minutos" o "3 cuadras".
 */
const CANTIDAD_PARA_LUGAR = /^(?:y )?(\d{1,2}) (?:para (?:el |la |los )?)?([a-z][a-z ]{2,30})$/;
// Sin una comuna, "para" solo cuenta con un lugar donde se deja agua: "5 para retirar" o "2 para el repartidor" no (D105).
const LUGAR_DE_ENTREGA =
  /^(?:otr[oa] )?(?:sucursal|local|casa|oficina|depto|departamento|bodega|tienda|negocio|restaurante?|cafe|otr[oa])\b/;

/**
 * Para qué lugar pide, si no es su casa ni una comuna (D137, Franco 2026-12-01): "8 para la oficina", "5 para el local
 * del centro". El pedido se anota igual y una persona confirma dónde se entrega; la respuesta no dice "Entrega en".
 * Devuelve el lugar tal como lo escribió (sin artículo, hasta 6 palabras) o null.
 */
const NO_ES_LUGAR = new RegExp(
  String.raw`^(?:que|ver|saber|cuando|cuanto|hoy|manana|pasado|ahora|ya|despues|luego|mas|esta|este|estos|estas|semana|proxima|siguiente|dia|fin|tarde|noche|lunes|martes|miercoles|jueves|viernes|sabado|domingo|retirar|devolver|cambiar|pagar|repartidor|chofer|(?:casa|depto|departamento|hogar)(?! de\b)|aca|aqui|alla|nosotros|mi|ti|usted|ustedes|mi casa|1|2|consumo|tomar|beber|el agua|agua|recargas?|bidones?)\b`,
);
// Momentos del día u ocasiones, no lugares (D125): "para temprano", "para el almuerzo", "para el asado".
// También fechas que no empiezan con día ni "mañana": "para el próximo lunes", "para otro día", "para navidad", "para dentro de 2 días".
const ES_UN_MOMENTO =
  /^(?:manna|mnna|mnn|manan|antes|temprano|medio|mediodia|desayuno|almuerzo|colacion|once|onces|cena|primera|ultima|rato|momento|altiro|urgente|finde|asado|evento|fiesta|cumpleanos|cumple|celebracion|proxim[oa]|otr[oa] (?:dia|semana|vez|lunes|martes|miercoles|jueves|viernes|sabado|domingo)|navidad|ano nuevo|dentro|despues)\b/;
const INFINITIVO = /^[a-zñ]+(?:ar|er|ir)(?:lo|los|la|las|le|les|me|te|se|nos)?\b/;
const ARTICULOS = /^(?:el|la|los|las|mi|mis|nuestro|nuestra|nuestros|nuestras|un|una) /;
const COLA_DE_CORTESIA =
  /\s+(?:por favor|porfa|porfis|gracias|muchas gracias|de antemano|hoy|manana|pasado manana|cuando (?:se )?puedan?|si se puede)\b.*$/;

// El lugar antes de la cantidad o del verbo: "para la oficina 2 de 20", "para la bodega quiero 3 de 20" (simulador, 46).
const LUGAR_ANTES_DE_LA_CANTIDAD =
  /\bpara\s+([a-zñ]+(?: [a-zñ]+){0,5}?)(?= \d| (?:quiero|queremos|necesito|necesitamos|mandame|mandenme|enviame|envieme|traeme|traigame|me|nos|favor|porfa|porfis)\b)/g;

// Un lugar nombrado sin "para" (D148): "a la oficina", "en la bodega", "al local", "a la casa de mi mamá", "donde mi mamá".
// Solo una lista cerrada de lugares, de parentescos o "casa de" alguien: "en conserjería", "a las 5", "a mi casa" o "donde
// siempre" son indicaciones, horas o su propia dirección.
const CABEZA_DE_LUGAR = String.raw`(?:(?:oficina|bodega|local|taller|sucursal|negocio|tienda|restaurante|restaurant|cafe|cafeteria|obra|galpon|fabrica|mama|papa|madre|padre|hermano|hermana|suegra|suegro|tia|tio|abuela|abuelo|hijo|hija|amiga|amigo|prima|primo|vecina|vecino|cunada|cunado|nuera|yerno)|(?:casa|depto|departamento) de)\b`;
// Un lugar que empieza con una de esas palabras es otro lugar aunque diga su comuna ("la oficina en Ñuñoa"): la comuna sola
// ("para Ñuñoa") sí es la dirección de siempre.
const LUGAR_CON_NOMBRE = new RegExp(String.raw`^(?:otr[oa] )?${CABEZA_DE_LUGAR}`);
const LUGAR_CON_PREPOSICION = new RegExp(
  String.raw`\b(?:a|al|en|donde)\s+(?:(?:la|el|mi|nuestra|nuestro|otra|otro) )?(${CABEZA_DE_LUGAR}(?: [a-zñ]+){0,4}?)(?= \d|$| (?:quiero|queremos|necesito|necesitamos|mandame|mandenme|enviame|envieme|traeme|traigame|me|nos|favor|porfa|porfis|gracias|por|para|pago|pagare|pagamos|pagar|transfiero|transferencia|efectivo|manana|hoy|pasado|antes|despues)\b)`,
  'g',
);

/**
 * `ampliado` en false mira solo el "para …" que cierra el mensaje: así "5 para retirar en la bodega" no se vuelve un pedido
 * (`cantidadParaLugar`, D105). Con true (lo normal) también busca el lugar antes de la cantidad y el que lleva "a" o "en".
 */
export function lugarMencionado(texto: string, ampliado = true): string | null {
  const plano = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  for (const parte of plano.split(/[,.;:!?\n¿¡]/)) {
    const limpia = parte
      .replace(/[^a-zñ0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // Primero lo que va al final ("2 de 20 para la oficina"); si no sirve, lo que va antes de la cantidad y, por último, el
    // lugar con "a" o "en".
    // El "para …" del final puede traer varios ("para el viernes para la oficina", "para mañana y para la bodega"): se miran uno
    // por uno, porque una fecha primero no debe tapar el lugar que viene después (exploración con mensajes etiquetados, D149).
    const cola = /\bpara\s+([a-zñ][a-zñ ]*)$/.exec(limpia)?.[1];
    const candidatos: Array<{ frase: string | undefined; puedeSerVerbo: boolean }> = (cola?.split(/\s+para\s+/) ?? [undefined]).map(
      (frase) => ({ frase, puedeSerVerbo: true }),
    );
    if (ampliado) {
      for (const m of limpia.matchAll(LUGAR_ANTES_DE_LA_CANTIDAD)) candidatos.push({ frase: m[1], puedeSerVerbo: true });
      for (const m of limpia.matchAll(LUGAR_CON_PREPOSICION)) candidatos.push({ frase: m[1], puedeSerVerbo: false });
    }
    for (const { frase, puedeSerVerbo } of candidatos) {
      if (!frase) continue;
      const conCola = frase.replace(COLA_DE_CORTESIA, '');
      // Sin artículo, un verbo ("para devolverlos", "para consultar") no es un lugar; con artículo sí ("para el taller").
      if (puedeSerVerbo && !ARTICULOS.test(conCola) && INFINITIVO.test(conCola)) continue;
      const lugar = conCola.replace(ARTICULOS, '').trim();
      if (lugar.length < 3 || NO_ES_LUGAR.test(lugar) || ES_UN_MOMENTO.test(lugar)) continue;
      // Una comuna sola ("para Ñuñoa") no es un lugar; "la oficina en Ñuñoa" sí (D148).
      if (detectarComuna(lugar) !== null && !LUGAR_CON_NOMBRE.test(lugar)) continue;
      return lugar.split(' ').slice(0, 6).join(' ');
    }
  }
  return null;
}

function cantidadParaLugar(t: string, hayComuna: boolean, texto: string): number | null {
  if (t.includes('?') || DEVOLUCION.test(t)) return null;
  const limpio = t
    .replace(SALUDOS, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = CANTIDAD_PARA_LUGAR.exec(limpio);
  if (!m) return null;
  const cantidad = Number(m[1]);
  const conLugar = /^(?:y )?\d{1,2} para /.test(limpio) && (LUGAR_DE_ENTREGA.test(m[2] ?? '') || lugarMencionado(texto, false) !== null);
  return cantidad >= 1 && (conLugar || hayComuna) ? cantidad : null;
}

// "Ya le transfiero, si me faltó eso no me envió el total" (chats reales, P16): faltó plata, no un bidón. Es un pago, no un reclamo.
const FALTANTE = /\b(?:me )?(?:falto|faltaron|faltaba)\b/;
const HABLA_DE_PLATA = /\b(?:total|monto|saldo|plata|pesos|dinero|abono|cuota|deuda|pago|transferi\w*|deposit\w*|abone|pague)\b|\$/;
const HABLA_DE_BIDONES = /\b(?:bidon\w*|envases?|botellon\w*|recargas?|agua|litros?)\b|\b\d+ ?(?:l|lts?)\b/;
/** true si lo que "faltó" es plata (y no se nombran bidones): el único motivo de reclamo es ese faltante. */
function faltaDePlata(t: string): boolean {
  return (
    FALTANTE.test(t) &&
    HABLA_DE_PLATA.test(t) &&
    !HABLA_DE_BIDONES.test(t) &&
    !RECLAMO.test(t.replace(new RegExp(FALTANTE.source, 'g'), ' '))
  );
}

// Un número suelto contesta a "¿necesita agua para mañana?" del equipo: "6", "Hola ya le aviso, 6", "6 por ahora", "4 Los Aromos"
// (chats reales, P16; Franco, 2026-12-02). Es un pedido sin tamaño: el bot nunca lo confirma, pregunta 20, 12 o 10 (o lo supone
// del último pedido y lo deja en revisión). Los tamaños 10, 12 y 20 solos no, porque pueden ser el tamaño y no la cantidad.
const RELLENO_DE_CANTIDAD =
  /\b(?:ya le aviso|le aviso|ya|si|sip|ok|okey|gracias|muchas gracias|porfa|porfis|por favor|por ahora|por el momento|por mientras|aprox|aproximadamente|mas o menos|unos|unas|nomas|no mas)\b/g;
// Lo que sigue a un número y no es un lugar: unidades, plata, tiempo, meses.
const NO_ES_UN_LUGAR_SUELTO = new RegExp(
  String.raw`^(?:l|lt|lts|litros?|hrs?|horas?|minutos?|min|pesos|mil|dias?|semanas?|meses|anos?|personas?|veces|x|de|del|para|por|y|a|en|con|gracias|porfa|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b`,
);
/** "6", "Hola, 6 por ahora" o "4 Los Aromos": la cantidad y, si dice un nombre propio detrás, el lugar. null si no es eso. */
function cantidadSola(texto: string): { cantidad: number; lugar?: string } | null {
  if (texto.includes('?') || texto.length > 60) return null;
  const sinRelleno = (l: string) =>
    preparar(l)
      .replace(SALUDOS, ' ')
      .replace(RELLENO_DE_CANTIDAD, ' ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // Las líneas con algo que decir: sin los saludos ni el "gracias" o "por ahora" sueltos.
  const lineas = texto
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => sinRelleno(l) !== '');
  // Solo el número (con saludo o relleno alrededor, en una o varias líneas).
  const numeros = lineas.map(sinRelleno);
  if (numeros.length === 1 && /^\d{1,2}$/.test(numeros[0] ?? '')) {
    const n = Number(numeros[0]);
    return n >= 1 && n <= 50 && !TAMANOS_DE_BIDON.has(n) ? { cantidad: n } : null;
  }
  // "4 Los Aromos": el número y un nombre propio (con mayúscula, como lo escribe quien nombra una calle o un local).
  const m = /^(?:y )?(\d{1,2}) +([A-ZÁÉÍÓÚÑ][\p{L}]+(?: [\p{L}]+){0,2})$/u.exec(lineas.at(-1) ?? '');
  if (lineas.length !== 1 || !m?.[1] || !m[2]) return null;
  const lugar = preparar(m[2]);
  if (NO_ES_UN_LUGAR_SUELTO.test(lugar) || NO_ES_LUGAR.test(lugar) || ES_UN_MOMENTO.test(lugar) || detectarComuna(m[2]) !== null)
    return null;
  return Number(m[1]) >= 1 ? { cantidad: Number(m[1]), lugar } : null;
}
const TAMANOS_DE_BIDON: ReadonlySet<number> = new Set([10, 12, 20]);

/**
 * Qué quiere el cliente, según reglas. Orden de decisión (el primero que calza gana):
 *   1. reclamo / factura / proveedor -> escalar a una persona (aunque también pida bidones).
 *   1b. cancelar, cambiar o mover un pedido -> "cambio", también a una persona (no se anota otro pedido encima).
 *   2. "lo de siempre" sin bidones nombrados -> repetir_pedido.
 *   3. pregunta (precio, zona, horario, pago), salvo que además pida con verbo y cantidad.
 *   4. pedido: bidones nombrados (si no hablan de devolver envases), o un verbo de pedir junto al producto.
 *   5. aviso de pago, saludo, cierre; si nada calza, "desconocido" (lo toma el LLM de respaldo).
 */
export function interpretar(texto: string): Interpretacion {
  const t = preparar(texto);
  const nombrados = extraerItems(texto);
  const comuna = detectarComuna(texto);
  const soloCuantos =
    nombrados.length === 0 && !PREGUNTA_ANTES_DEL_VERBO.test(t) && !(REPETIR.test(t) && /\b(?:agreg|sum)/.test(t))
      ? (CANTIDAD_SUELTA.exec(t)?.[1] ?? cuantosYQueDia(texto) ?? (comuna !== null ? CANTIDAD_A_COMUNA.exec(t)?.[1] : undefined))
      : undefined;
  const items: ItemInterpretado[] = soloCuantos ? [{ tipo: 'no_especificado', cantidad: Number(soloCuantos) }] : nombrados;
  const fecha = extraerFecha(texto);

  const pago = formaDePago(t);
  // Con una comuna en el mensaje solo cuenta un lugar con nombre ("a la oficina, Ñuñoa"): "para el edificio Los Aromos, Ñuñoa" es
  // la dirección. Sin la comuna, cualquier lugar que no sea una hora, una fecha o su casa (D137, D148).
  const lugarDicho = lugarMencionado(texto);
  const lugar = lugarDicho !== null && (comuna === null || LUGAR_CON_NOMBRE.test(lugarDicho)) ? lugarDicho : null;

  const resultado = (intencion: Intencion, extra: Partial<Interpretacion> = {}): Interpretacion => ({
    intencion,
    items,
    ...(fecha !== undefined && { fecha_texto: fecha }),
    ...(comuna !== null && { comuna_mencionada: comuna.nombre }),
    ...(pago !== undefined && CON_FORMA_DE_PAGO.has(intencion) && { forma_pago: pago }),
    ...(intencion === 'pedido' && lugar !== null && { lugar_mencionado: lugar }),
    ...extra,
  });

  if (SOLO_EMOJI_AMABLE.test(texto) && /\S/.test(texto)) return resultado('cierre');
  // Con cantidad y tamaño ("me equivoqué, son 3 de 20") se anota para revisión, como antes (D148).
  const completo = nombrados.some((item) => item.tipo !== 'no_especificado' && item.cantidad !== null);
  if (corrigeConAsterisco(texto) || (!completo && CORRIGE_LO_PEDIDO.test(t))) return resultado('cambio', { accion: 'escalar' });

  const esReclamo = (RECLAMO.test(t) || llegoMenosDeLoPedido(t)) && !faltaDePlata(t);
  const escalada = esReclamo ? 'reclamo' : FACTURA.test(t) ? 'factura' : PROVEEDOR.test(t) ? 'proveedor' : undefined;
  if (escalada) return resultado(escalada, { accion: 'escalar' });

  const verbo = VERBO_PEDIDO.test(sinQuienLoTrae(t));
  const sinItems = items.length === 0 && (MEJOR_CANTIDAD.test(t) || (!verbo && OTRO_MOMENTO.test(t)));
  if (CAMBIO.test(t.replace(CANCELAR_ES_PAGAR, ' ')) || AGREGAR_AL_PEDIDO.test(t) || sinItems) {
    return resultado('cambio', { accion: 'escalar' });
  }

  // Una pregunta ("¿cuánto sale lo mismo de siempre?") nunca debe crear un pedido.
  if (REPETIR.test(t.replace(NO_REPITE, ' ')) && items.length === 0 && !tipoDePregunta(t, comuna !== null))
    return resultado('repetir_pedido');

  const diaPreguntado = items.length === 0 && !verbo && comuna === null ? diaPorElQuePregunta(texto, t) : null;
  if (diaPreguntado) return resultado('pregunta', { tipo_pregunta: 'dia_de_reparto', fecha_texto: diaPreguntado });

  let tipoPregunta = tipoDePregunta(t, comuna !== null);
  // "Mándame 2 de 20, ¿llegan hoy?" es un pedido: con bidones nombrados, "cuándo llega" no es una pregunta suelta (D127).
  if (tipoPregunta === 'entrega' && items.length > 0) tipoPregunta = undefined;
  // Solo una comuna y un "?": "¿Vitacura?" se entiende como pregunta de zona.
  if (!tipoPregunta && comuna !== null && t.includes('?') && items.length === 0 && !verbo) tipoPregunta = 'zona';
  if (!tipoPregunta && items.length === 0 && HORARIO_HOY_O_MANANA.test(t)) tipoPregunta = 'horario';
  // "2 de 20 a domicilio" es un pedido: sin "?" solo cuenta si no nombra bidones.
  if (!tipoPregunta && (items.length === 0 || t.includes('?')) && ZONA_SIN_COMUNA.test(t)) tipoPregunta = 'zona';
  if (tipoPregunta && !(verbo && items.some((item) => item.cantidad !== null))) {
    return resultado('pregunta', { tipo_pregunta: tipoPregunta });
  }

  // Lo que cuenta de bidones que ya llegaron o que ya pagó no es un pedido nuevo (D121).
  if (items.length > 0 && !verbo && PAGO_DE_ALGO.test(t) && PAGA_LO_PEDIDO.test(t) && !/\bpara\b/.test(t) && !REPETIR.test(t)) {
    return { ...resultado('pago'), items: [] };
  }
  if (items.length > 0 && !verbo && YA_ENTREGADO.test(t)) {
    return { ...resultado(/\brecibid[oa]s?\b|\brecibi\b|\bgracias\b/.test(t) ? 'cierre' : 'desconocido'), items: [] };
  }

  // Vacíos listos en conserjería: se anotan para el repartidor (D103).
  if (items.length === 0 && !verbo && VACIOS_LISTOS.test(t)) return { ...resultado('envases'), items: [] };

  // "5 para Las Condes": un pedido sin tamaño (D103).
  const suelta = items.length === 0 && !verbo ? cantidadParaLugar(t, comuna !== null, texto) : null;
  if (suelta !== null) {
    return { ...resultado('pedido', { accion: 'preguntar_tipo' }), items: [{ tipo: 'no_especificado', cantidad: suelta }] };
  }

  // "6", "4 Los Aromos": la cantidad sola, sin tamaño (chats reales, P16).
  const sola = items.length === 0 && !verbo && comuna === null ? cantidadSola(texto) : null;
  if (sola) {
    return {
      ...resultado('pedido', { accion: 'preguntar_tipo', ...(sola.lugar && { lugar_mencionado: sola.lugar }) }),
      items: [{ tipo: 'no_especificado', cantidad: sola.cantidad }],
    };
  }

  const pideEnvases = SIN_ENVASE.test(t);
  if (items.length === 0 && !verbo && !/\d/.test(t) && NO_TIENE_ENVASES.test(t)) return resultado('pregunta', { tipo_pregunta: 'envases' });
  // "3, y cóbrame los envases": la única cantidad del mensaje es el pedido, con carga inicial (P12).
  if (pideEnvases && items.length === 0 && !t.includes('?')) {
    const numeros = [...t.matchAll(NUMERO_SUELTO)].map((m) => Number(m[1]));
    const [cantidad] = numeros;
    if (numeros.length === 1 && cantidad !== undefined && cantidad >= 1) {
      return resultado('pedido', { items: [{ tipo: 'no_especificado', cantidad }], accion: 'preguntar_tipo', pide_envase: true });
    }
  }
  // Si habla de vacíos o de lo que tiene y otra parte pide, el pedido son solo los ítems de esa parte.
  const hablaDeVacios = DEVOLUCION.test(t);
  const loQueTiene =
    items.length > 0 &&
    !pideEnvases &&
    texto.length <= MAXIMO_PARA_SEPARAR &&
    (hablaDeVacios || (PUEDE_SER_LO_QUE_TIENE.test(t) && texto.split(SEPARADORES).some((p) => DE_LO_QUE_TIENE.test(preparar(p)))));
  const aparte = loQueTiene ? itemsAparteDeLosVacios(texto) : [];
  // "Me quedan 2, mándame 3 más": lo nombrado es lo que tiene; lo que pide no se sabe y se pregunta.
  const delPedido = aparte.length > 0 ? aparte : loQueTiene && !hablaDeVacios && verbo ? [] : items;
  const quierePedir =
    delPedido.length > 0
      ? aparte.length > 0 || pideEnvases || !DEVOLUCION.test(t) || (verbo && !/\bdevolver\b/.test(t))
      : (verbo && (MENCIONA_PRODUCTO.test(t) || PEDIR_EXPLICITO.test(t))) ||
        (PIDE_SIN_VERBO.test(t) && (fecha !== undefined || CON_PORFA.test(t))) ||
        (SE_QUEDO_SIN.test(t) && !DEVOLUCION.test(t)) ||
        PREGUNTA_SI_HAY.test(t) ||
        QUIERE_SER_CLIENTE.test(t) ||
        COMO_PEDIR.test(t);
  if (quierePedir) {
    const accion = accionDePedido(delPedido);
    // Si además preguntó algo ("mándame 2 de 20, ¿a qué hora llegan?"), la pregunta va con el pedido (D95).
    // "Con entrega el viernes" calza con los días de reparto, pero en un pedido no es una pregunta: sin "?" vale solo
    // si es una frase de pregunta ("a qué hora", "cuándo llegan").
    const pregunta = tipoPregunta && (t.includes('?') || tipoPregunta !== 'horario' || PREGUNTA_HORARIO.test(t)) ? tipoPregunta : undefined;
    return resultado('pedido', {
      items: delPedido,
      ...(accion && { accion }),
      ...(pideEnvases && { pide_envase: true }),
      ...(aparte.length > 0 && hablaDeVacios && { menciona_vacios: true }),
      ...(pregunta && { tipo_pregunta: pregunta }),
    });
  }

  // Envases vacíos para devolver (regla 5: se anotan para el repartidor). No es un pedido.
  if (DEVOLUCION.test(t) && !pideEnvases) {
    const envases = items.reduce((suma, item) => suma + (item.cantidad ?? 0), 0);
    return { ...resultado('envases'), items: [], ...(envases > 0 && { envases_a_retirar: envases }) };
  }

  if (MENCION_PAGO.test(t)) return resultado('pago');
  if (esSoloSaludo(t)) return resultado('saludo');
  if (esSoloCierre(t) || SOLO_UNA_DISCULPA.test(t)) return resultado('cierre');
  return resultado('desconocido');
}
