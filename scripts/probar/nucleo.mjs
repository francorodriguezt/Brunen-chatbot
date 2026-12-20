// Conversación con el bot sin WhatsApp ni red: la misma lógica que atiende los mensajes (src/flujo.ts), con la memoria en
// RAM, la lista de precios del código y datos inventados. Lo usan `npm run probar-bot` y su prueba.

const TELEFONO = '56900000000';
const DATOS_FICTICIOS = 'Banco de Prueba · cuenta 000000 · RUT 11.111.111-1 (ficticios)';
const CLIENTE_DE_PRUEBA = {
  nombre: 'Ana Prueba',
  direccion: 'Calle Falsa 123',
  comuna: 'Ñuñoa',
  tipo: 'normal',
  precioEspecial20L: null,
  envasesPendientes: 1,
  avisoHora: false,
  credito: '',
  notas: '',
  estado: 'activo',
  avisos: [],
};

/** Lo mismo que guarda MemoriaConversaciones en D1, pero en RAM. */
function memoriaEnRam() {
  const estados = new Map();
  const ultimos = new Map();
  return {
    obtener: async (telefono) => estados.get(telefono) ?? null,
    guardar: async (telefono, estado) => void estados.set(telefono, estado),
    borrar: async (telefono) => void estados.delete(telefono),
    ultimoPedido: async (telefono) => ultimos.get(telefono) ?? null,
    guardarUltimoPedido: async (telefono, items) => void ultimos.set(telefono, items),
  };
}

/** `m`: atenderTexto, proponerEntrega, interpretarConRespaldo y TABLA_PRECIOS del código del bot. */
export function crearSimulador(m, { feriados, ahora = new Date() }) {
  let memoria = memoriaEnRam();
  let tipo = 'nuevo';
  let numero = 0;
  let usados = 0;
  let ultimo = null;

  const puertos = () => ({
    memoria,
    buscarCliente: async (telefono) =>
      tipo === 'conocido' ? { estado: 'encontrado', cliente: { ...CLIENTE_DE_PRUEBA, telefono } } : { estado: 'nuevo' },
    cargarPrecios: async () => ({ tabla: m.TABLA_PRECIOS, origen: 'hoja', problemas: [] }),
    proponerEntrega: (solicitada) => m.proponerEntrega({}, ahora, { solicitada, cargar: async () => feriados }),
    // `confirmarSolo` como en producción (D126): el bot confirma solo lo que es seguro.
    servicio: async () => ({ reducido: false, mensajeExcepcion: '', datosDeTransferencia: DATOS_FICTICIOS, confirmarSolo: true }),
    // Sin claves: solo las reglas, sin IA y sin red.
    interpretar: (texto) => m.interpretarConRespaldo(texto, {}),
    estadoDeMiPedido: async () =>
      ultimo ? { tipo: ultimo.confirmarSolo ? 'agendado' : 'por_confirmar', fecha: ultimo.fechaEntrega } : null,
    // "¿Cuánto es?" (D174): el total del último pedido anotado, solo si todas sus líneas tienen precio.
    totalDeMiPedido: async () =>
      ultimo && ultimo.lineas.every((l) => typeof l.subtotal === 'number')
        ? {
            fecha: ultimo.fechaEntrega,
            lineas: ultimo.lineas.map((l) => ({ tipo: l.tipo, cantidad: l.cantidad })),
            total: ultimo.lineas.reduce((suma, l) => suma + l.subtotal, 0),
          }
        : null,
  });

  const reiniciar = () => {
    memoria = memoriaEnRam();
    ultimo = null;
    usados = 0;
  };

  return {
    comoCliente(nuevoTipo) {
      tipo = nuevoTipo;
    },
    reiniciar,
    /** Si `texto` es un comando (empieza con "/"), lo hace y devuelve qué decir; si es un mensaje, null. */
    comando(texto) {
      if (!texto.startsWith('/')) return null;
      if (texto === '/cliente' || texto === '/nuevo') {
        tipo = texto === '/cliente' ? 'conocido' : 'nuevo';
        reiniciar();
        return tipo === 'conocido' ? 'Ahora eres Ana Prueba, de Ñuñoa, con 1 vacío por devolver.' : 'Ahora eres un cliente nuevo.';
      }
      if (texto === '/reiniciar') {
        reiniciar();
        return 'Conversación olvidada.';
      }
      return '/cliente (ya tiene ficha) · /nuevo · /reiniciar · /salir';
    },
    get mensajesUsados() {
      return usados;
    },
    async enviar(texto) {
      numero++;
      const { decision } = await m.atenderTexto({ texto, telefono: TELEFONO, wamid: `sim-${numero}`, ahora }, puertos());
      if (decision.respuesta !== null) usados++;
      if (decision.pedido) ultimo = decision.pedido;
      return {
        intencion: decision.intencion,
        respuesta: decision.respuesta,
        pedido: decision.pedido,
        completaPedido: decision.completarPedido?.idPedido,
        alerta: decision.alerta,
      };
    },
  };
}

/** En palabras: qué recibe el cliente y qué quedaría en el panel. */
export function describir(r) {
  const lineas = [r.respuesta === null ? 'bot: (no responde: no gasta mensaje)' : `bot: ${r.respuesta.replaceAll('\n', '\n     ')}`];
  if (r.pedido) {
    const items = r.pedido.lineas.map((l) => `${l.cantidad} × ${l.tipo.replace('L', ' L')}`).join(', ');
    lineas.push(
      `   se anota: ${items} para el ${r.pedido.fechaEntrega} (${r.pedido.confirmarSolo ? 'Confirmado por el bot' : r.pedido.estado})${r.pedido.observaciones ? ` · ${r.pedido.observaciones}` : ''}`,
    );
  }
  if (r.completaPedido) lineas.push(`   completa el pedido ${r.completaPedido}`);
  if (r.alerta) lineas.push(`   aviso (${r.alerta.tipo}): ${r.alerta.resumen}`);
  return lineas;
}
