/**
 * Que el teléfono no se bloquee en plena ruta (D64, D207), con el "wake lock" del navegador.
 *
 * El iPhone solo lo da la primera vez justo después de un toque: al cargar la ruta lo rechaza. Por eso la app lo vuelve a
 * intentar con cada toque hasta conseguirlo, y dice bajo la casilla en qué está. El navegador lo suelta solo al cambiar de
 * aplicación, y al volver se pide de nuevo.
 */

export function crearPantalla({ pedir, debe, alCambiar = () => {} }) {
  let bloqueo = null;
  let ajustando = false;
  let rechazada = false; // la negó aun después de un toque
  let otraVez = false; // algo cambió mientras el teléfono contestaba (por ejemplo, la casilla): se revisa de nuevo

  async function unaVez(conToque) {
    try {
      if (debe() && !bloqueo) {
        const nuevo = await pedir();
        bloqueo = nuevo;
        rechazada = false;
        nuevo.addEventListener('release', () => {
          if (bloqueo === nuevo) bloqueo = null;
          alCambiar();
        });
      } else if (!debe() && bloqueo) {
        await bloqueo.release();
        bloqueo = null;
      }
    } catch {
      if (conToque) rechazada = true;
      bloqueo = null; // sin un toque, con poca batería o sin permiso: el teléfono se comporta como siempre
    }
  }

  return {
    encendida: () => bloqueo !== null,
    rechazada: () => rechazada,
    async ajustar({ conToque = false } = {}) {
      if (ajustando) {
        otraVez = true;
        return;
      }
      ajustando = true;
      do {
        otraVez = false;
        await unaVez(conToque);
      } while (otraVez);
      ajustando = false;
      alCambiar();
    },
  };
}

/**
 * iPhone con la app en la pantalla de inicio y iOS anterior al 18.4: el sistema responde que sí y la pantalla se apaga
 * igual (https://bugs.webkit.org/show_bug.cgi?id=254545). Solo lo arregla el ajuste del teléfono.
 */
export function seApagaIgual(agente, instalada) {
  const version = /iPhone OS (\d+)_(\d+)/.exec(agente);
  if (!instalada || !version) return false;
  const [mayor, menor] = [Number(version[1]), Number(version[2])];
  return mayor < 18 || (mayor === 18 && menor < 4);
}

/** Lo que se lee bajo la casilla: antes no hacía nada sin entregas y no lo decía. */
export function textoDePantalla({ quiere, quedan, encendida, seApaga, rechazada = false }) {
  if (!quiere) return '';
  if (seApaga) {
    return 'En este iPhone la pantalla se apaga igual. En Ajustes, Pantalla y brillo, Bloqueo automático, elige Nunca mientras repartes.';
  }
  if (!quedan) return 'Se activa cuando tengas entregas pendientes.';
  if (encendida) return 'Activa: la pantalla no se apaga mientras la app esté abierta.';
  return rechazada
    ? 'El teléfono no lo permitió. En sus ajustes de pantalla, en Bloqueo automático, elige un tiempo más largo mientras repartes.'
    : 'Toca la pantalla una vez para activarla.';
}
