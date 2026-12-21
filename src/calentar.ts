/**
 * Calentamiento al arrancar (D202).
 *
 * El bot entiende los mensajes con cientos de expresiones regulares y V8 compila cada una **la primera vez que se usa**. Con
 * poco tráfico, Cloudflare crea un proceso nuevo para casi cada mensaje, y ese mensaje pagaba toda la compilación: entre 20 y
 * 65 ms de CPU, cuando el plan gratis da 10 (medido en producción el 2026-12-21). Cloudflare tolera excesos sueltos, pero si
 * corta uno, ese cliente se queda sin respuesta.
 *
 * El arranque tiene su propio límite, 1 segundo, y no se descuenta de ningún mensaje
 * (https://developers.cloudflare.com/workers/platform/limits/#worker-startup-time). Por eso aquí, al cargar el programa, se
 * recorren las reglas con mensajes de muestra. Solo funciones puras: nada de red, base ni hora actual, que al arrancar no se puede.
 */

import type { Cliente } from './clientes';
import { responderEnContexto, soloUnTamano } from './contexto';
import type { Espera } from './conversacion';
import {
  direccionEnElPedido,
  diceQueNoHayEdificio,
  leerComplemento,
  leerDatosDelCliente,
  leerEdificio,
  nombreEnElPedido,
  nombrePropio,
  soloUnNombre,
} from './datos';
import { fechaHoraLocal } from './despacho';
import { fechaEnPalabras, resolverFechaTexto } from './fechas';
import * as r from './interprete';
import { preguntaPorLlegada, preguntaPorTotal, sinPreguntaDeLlegada } from './llegada';
import { decidir, type EntradaMotor } from './motor';
import { TABLA_PRECIOS } from './precios';

/** Lo que se le pregunta a un texto. Una prueba comprueba que esté todo lo que usan el motor y el flujo. */
export const REGLAS_DE_UN_TEXTO: ReadonlyArray<(texto: string) => unknown> = [
  r.alternativaCondicional,
  r.cantidadAproximada,
  r.cantidadDespuesDelTamano,
  r.cantidadSinDecidir,
  r.diaDePago,
  r.diaPorElegir,
  r.diceCuantos,
  r.diceQueNoTieneEnvases,
  r.diceSerEmpresa,
  r.dioElMotivo,
  r.esVistoBueno,
  r.extraerFecha,
  r.extraerItems,
  r.fechasPedidasDistintas,
  r.habloConDuda,
  r.hablaDeLosVacios,
  r.indicacionDeEntrega,
  r.indicacionesDeEntrega,
  r.nombraLoHabitual,
  r.otroProductoPedido,
  r.pideBidonChico,
  r.pideBidonGrande,
  r.pideBorrarSusDatos,
  r.pideOtroPrecio,
  r.pideQueSeRepita,
  r.pideUnaPersona,
  r.pideUrgencia,
  r.preferenciaDeHorario,
  r.preguntaSinEnvase,
  r.quiereAgregar,
  r.quiereCancelar,
  r.refiereAOtroPedido,
  r.repiteConCambios,
  r.seArrepintioDeCancelar,
  r.sinVaciosListos,
  r.tieneVerboDePedido,
  // De los demás archivos que leen el texto del cliente:
  direccionEnElPedido,
  diceQueNoHayEdificio,
  leerComplemento,
  leerDatosDelCliente,
  leerEdificio,
  nombreEnElPedido,
  nombrePropio,
  preguntaPorLlegada,
  preguntaPorTotal,
  sinPreguntaDeLlegada,
  soloUnNombre,
  soloUnTamano,
];

/**
 * Uno por cada camino del intérprete, que se detiene en la primera regla que calza. Con y sin emoji: V8 guarda distinto un
 * texto con emoji y compila la misma expresión dos veces.
 */
const MUESTRAS = [
  'Hola! necesito 3 de 20 para mañana porfa 🙏',
  'hola, xyz necesito aguita pal finde',
  '2 de 12 y 1 de 20 para el lunes 11 de enero, pago por transferencia',
  'cuánto sale el de 20? reparten en Macul el sábado?',
  'quiero cancelar mi pedido porque me voy de viaje',
  'Ana Ficticia, Calle Inventada 123 depto 45, Ñuñoa 🏠',
  'el agua tiene mal olor, no me ha llegado',
  'muchas gracias, feliz navidad 🎄',
];
const ESPERAS: readonly Espera[] = ['tipo', 'cantidad', 'pedido', 'datos', 'comuna', 'edificio', 'lo_de_siempre', 'cotizacion'];

const CLIENTE: Cliente = {
  telefono: '56900000000',
  nombre: 'Muestra',
  direccion: 'Calle Inventada 123',
  comuna: 'Ñuñoa',
  tipo: 'normal',
  precioEspecial20L: null,
  envasesPendientes: 0,
  avisoHora: false,
  credito: '',
  notas: '',
  estado: 'activo',
  avisos: [],
};

const entrada = (texto: string, cliente: EntradaMotor['cliente']): EntradaMotor => ({
  interpretacion: r.interpretar(texto),
  texto,
  telefono: CLIENTE.telefono,
  wamid: 'wamid.calentar',
  ahora: new Date('2026-01-05T12:00:00Z'),
  cliente,
  ultimoPedido: [{ tipo: '20L', cantidad: 2 }],
  tamanoDeSiempre: '20L',
  precios: { tabla: TABLA_PRECIOS, origen: 'hoja', problemas: [] },
  entrega: { fecha: '2026-01-06', mismoDia: false, feriadosAlDia: true },
  servicio: { reducido: false, mensajeExcepcion: '', datosDeTransferencia: 'muestra', confirmarSolo: true },
});

export function* pasosDeCalentamiento(): Generator<() => unknown> {
  for (const texto of MUESTRAS) {
    yield () => decidir(entrada(texto, { estado: 'encontrado', cliente: CLIENTE }));
    yield () => decidir(entrada(texto, { estado: 'nuevo' }));
    yield () => r.indicacionSuelta(texto, 'desconocido');
    for (const regla of REGLAS_DE_UN_TEXTO) yield () => regla(texto);
    for (const espera of ESPERAS) {
      yield () => responderEnContexto(texto, { espera, items: [{ tipo: '20L', cantidad: null }], id_pedido: 'P260105-AAAAA' });
    }
  }
  // El formato de fechas con la zona horaria de Chile también se arma una sola vez y es de lo más caro.
  yield () => fechaHoraLocal(new Date('2026-01-05T12:00:00Z'));
  yield () => fechaEnPalabras('2026-01-05');
  yield () => resolverFechaTexto('lunes', '2026-01-05');
}

/** Se llama una vez, al cargar el programa. Un error aquí no puede impedir que el bot arranque. */
export function calentar(pasos: Iterable<() => unknown> = pasosDeCalentamiento()): void {
  for (const paso of pasos) {
    try {
      paso();
    } catch (error) {
      console.error('Un paso del calentamiento falló:', error instanceof Error ? error.message : error);
    }
  }
}
