import { describe, expect, it } from 'vitest';
import { responderEnContexto } from '../src/contexto';
import type { EstadoConversacion } from '../src/conversacion';
import { direccionEnElPedido, leerComplemento, nombreEnElPedido, nombrePropio, soloUnNombre } from '../src/datos';
import {
  indicacionesDeEntrega,
  interpretar,
  alternativaCondicional,
  cantidadAproximada,
  cantidadDespuesDelTamano,
  cantidadSinDecidir,
  diaDePago,
  diaPorElegir,
  diceSerEmpresa,
  fechasPedidasDistintas,
  habloConDuda,
  nombraLoHabitual,
  otroProductoPedido,
  pideOtroPrecio,
  pideUrgencia,
  preferenciaDeHorario,
  quiereCancelar,
  refiereAOtroPedido,
  repiteConCambios,
  sinVaciosListos,
  diceQueNoTieneEnvases,
  indicacionSuelta,
  pideBorrarSusDatos,
  pideQueSeRepita,
  pideUnaPersona,
  preguntaSinEnvase,
  seArrepintioDeCancelar,
  quiereAgregar,
} from '../src/interprete';
import { preguntaPorLlegada, preguntaPorTotal } from '../src/llegada';

/**
 * El plan gratis de Workers da 10 ms de CPU por mensaje y un cliente (o alguien que escriba al número) puede mandar texto
 * hecho para atascar las expresiones regulares. Estos textos están pensados para eso: el intérprete tiene que contestar en
 * una fracción de ese tiempo con cualquiera de ellos. El tope es holgado a propósito (50 ms) para no fallar en una
 * máquina lenta; con las expresiones actuales cada uno tarda muy por debajo.
 */
const MAXIMO_MS = 50;
const LARGO = 1000; // WhatsApp acepta mucho más, pero el bot ya corta lo largo antes de analizar (D124)

const HOSTILES: Array<[string, string]> = [
  // Los que marcó el analizador de GitHub (D194): el primero tardaba medio segundo.
  ['un asterisco y miles de espacios', `*${' '.repeat(4090)}*`],
  ['espacios y un asterisco', `${' '.repeat(4090)}*`],
  ['miles de saltos de línea', '\n'.repeat(4096)],
  ['saltos con asterisco y número', '\n*1'.repeat(1300)],
  ['un salto, un número y espacios', `\n1*${' '.repeat(4090)}1`],
  ['espacios', ' '.repeat(LARGO)],
  ['"de " repetido', 'de '.repeat(LARGO / 3)],
  ['dígitos', '1234567890'.repeat(LARGO / 10)],
  ['número y letra', 'a1 '.repeat(LARGO / 3)],
  ['porque repetido', 'porque '.repeat(LARGO / 7)],
  ['reparten para el', `reparten ${'para el '.repeat(LARGO / 8)}`],
  ['el 24 repetido', 'el 24 '.repeat(LARGO / 6)],
  ['docenas', 'media docena de '.repeat(LARGO / 16)],
  ['comas', ',,,, '.repeat(LARGO / 5)],
  ['de las N a las N', 'de las 9 a las '.repeat(LARGO / 15)],
  ['en N semanas', 'en 2 semanas '.repeat(LARGO / 13)],
  ['para la semana', 'para la semana '.repeat(LARGO / 15)],
  ['lugar antes de la cantidad', 'para la oficina 2 de 20 '.repeat(LARGO / 24)],
  ['"para" y palabras sueltas', 'para a '.repeat(LARGO / 7)],
  ['"para" con seis palabras sin cantidad', 'para ab ab ab ab ab '.repeat(LARGO / 20)],
  ['después del', 'despues del 2 '.repeat(LARGO / 14)],
  ['horario de', 'horario de 9 a '.repeat(LARGO / 15)],
  ['no alcancé', 'no alcance a dejar '.repeat(LARGO / 19)],
  ['saltos de línea', 'Calle Falsa 1\n'.repeat(LARGO / 14)],
  ['mayúsculas y números', 'Los Aromos 4 '.repeat(LARGO / 13)],
  ['emojis', '👍🙏'.repeat(LARGO / 4)],
  ['palabras largas', 'a'.repeat(LARGO)],
  ['quiero repetido', 'quiero 2 de 20 '.repeat(LARGO / 15)],
  ['"o" entre números', '2 o '.repeat(LARGO / 4)],
  ['guiones entre números', '2 - '.repeat(LARGO / 4)],
  ['rangos sin terminar', '2 a 3 de '.repeat(LARGO / 9)],
  ['espacios entre guiones', '2' + ' '.repeat(LARGO) + '-' + ' '.repeat(LARGO) + '3'],
  ['otros productos', 'dispensador vasos tapas '.repeat(LARGO / 24)],
  // Hasta 600 caracteres se separa el mensaje por partes para ver qué pide y qué cuenta de los vacíos (D148).
  ['los vacíos repetidos', '2 de 20 ' + 'los envases '.repeat(48)],
  ['los N sin terminar', '2 de 20 ' + 'los 2 bidones '.repeat(40) + 'vacios'],
  ['verbos de los vacíos', '2 de 20 ' + 'tengo dejo cambio '.repeat(30)],
  ['vacíos y verbo de pedir sin coma', '2 de 20 ' + 'tengo 3 vacios mandame 3 de 20 '.repeat(18)],
  ['"N o M" y departamento', 'depto 12 o 13 tengo 5 o 6 vacios '.repeat(30)],
  ['otros productos separados por comas', 'quiero 2 de 20, vasos, '.repeat(24)],
  ['"si puedes" después de cada cantidad', '2 de 20 si puedes '.repeat(LARGO / 18)],
  ['días alternativos y descartes', 'no estoy lunes o martes sin el '.repeat(LARGO / 31)],
  // Lo que agregó la exploración con mensajes etiquetados (D149).
  ['fechas encadenadas con "para"', 'para el viernes para hoy para el 15 de enero '.repeat(LARGO / 45)],
  ['días de la semana seguidos', 'lunes martes miercoles jueves viernes sabado domingo '.repeat(LARGO / 50)],
  ['lugar, pago y fecha sin comas', 'a la oficina pago en efectivo el lunes '.repeat(LARGO / 38)],
  ['"para" con lugares encadenados', 'para la oficina para la bodega para mi mama '.repeat(LARGO / 43)],
  ['"si puedes" con hueco largo', '2 de 20 ' + 'para el viernes pago en efectivo '.repeat(25) + 'si puedes '.repeat(10)],
  ['cantidad con "x"', '4x20 '.repeat(LARGO / 5)],
  ['dudas y empresas', 'tal vez somos una empresa no se si '.repeat(LARGO / 34)],
  ['número después del tamaño', 'bidon de 20, '.repeat(LARGO / 13)],
  ['nombre y liga encadenados', '3 bidones de agua de los de '.repeat(LARGO / 29)],
  ['unidades y diminutivos', '3 uds bidoncitos de agua del '.repeat(LARGO / 29)],
  ['"de a" y saludos encadenados', 'ah de a de a de a de '.repeat(LARGO / 21)],
  ['verbos de pedir encadenados', 'que sean me traes quisiera mandame dame '.repeat(LARGO / 41)],
  ['reclamo con verbo', 'venia con poca agua nunca llego '.repeat(LARGO / 31)],
];

const ESTADOS: EstadoConversacion[] = [
  { espera: 'tipo', items: [{ tipo: 'no_especificado', cantidad: 4 }] },
  { espera: 'cantidad', items: [{ tipo: '20L', cantidad: null }] },
  { espera: 'pedido', items: [] },
];

function milisegundos(f: () => unknown): number {
  const inicio = performance.now();
  f();
  return performance.now() - inicio;
}

describe('rendimiento del intérprete con textos hostiles (D145)', () => {
  // Con el computador cargado una medición suelta puede salir alta: se repite. Una regla lenta de verdad falla las tres veces.
  it.each(HOSTILES)('%s', { retry: 2 }, (_nombre, texto) => {
    for (const f of [
      () => interpretar(texto),
      () => preferenciaDeHorario(texto),
      () => indicacionesDeEntrega(texto),
      () => sinVaciosListos(texto),
      () => quiereCancelar(texto),
      () => direccionEnElPedido(texto),
      () => cantidadSinDecidir(texto),
      () => otroProductoPedido(texto),
      () => diaPorElegir(texto),
      () => fechasPedidasDistintas(texto),
      () => diceSerEmpresa(texto),
      () => habloConDuda(texto),
      () => cantidadDespuesDelTamano(texto),
      () => alternativaCondicional(texto),
      () => cantidadAproximada(texto),
      () => pideUrgencia(texto),
      () => pideOtroPrecio(texto),
      () => repiteConCambios(texto),
      () => nombraLoHabitual(texto),
      () => diaDePago(texto),
      () => refiereAOtroPedido(texto),
      () => quiereAgregar(texto),
      () => indicacionSuelta(texto, 'desconocido'),
      () => pideUnaPersona(texto),
      () => pideBorrarSusDatos(texto),
      () => pideQueSeRepita(texto),
      () => preguntaSinEnvase(texto),
      () => seArrepintioDeCancelar(texto),
      () => nombrePropio(texto),
      () => diceQueNoTieneEnvases(texto),
      () => nombreEnElPedido(texto),
      () => leerComplemento(texto),
      () => soloUnNombre(texto),
      () => preguntaPorLlegada(texto),
      () => preguntaPorTotal(texto),
      ...ESTADOS.map((estado) => () => responderEnContexto(texto, estado)),
    ]) {
      f(); // calienta
      expect(milisegundos(f)).toBeLessThan(MAXIMO_MS);
    }
  });
});
