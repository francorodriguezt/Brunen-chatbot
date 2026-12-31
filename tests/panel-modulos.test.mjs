import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fechaLarga, humanizarEstados, quienHizo, sumarDias, telefonoLegible, totalDe } from '../panel/admin/modulos/formatos.js';
import { esIPhone, textoDeInstalacion } from '../panel/admin/modulos/instalar.js';
import { vistaDeLaDireccion } from '../panel/admin/modulos/comun.js';
import { bidonesEnTexto } from '../panel/admin/modulos/furgon.js';
import { loQueFaltaParaConfirmar, seConfirmaJuntoAOtros } from '../panel/admin/modulos/formatos.js';
import { aciertoDelBot, frasesDelBot } from '../panel/admin/modulos/bot.js';
import {
  TOPE_AL_BUSCAR,
  TOPE_DE_PEDIDOS,
  fechaCorta,
  fraseDePedidos,
  partirGrupos,
  pesosCortos,
  precioSugerido,
} from '../panel/admin/modulos/formatos.js';

describe('las listas del panel (D205)', () => {
  it('la fecha corta lleva el año solo si no es este', () => {
    expect(fechaCorta('2026-10-29', '2026-12-21')).toBe('29 oct');
    expect(fechaCorta('2024-10-29', '2026-12-21')).toBe('29 oct 2024');
    expect(fechaCorta('', '2026-12-21')).toBe('');
  });

  it('dice cuántos pedidos se ven y de qué', () => {
    expect(fraseDePedidos({ cantidad: 0, grupo: 'todos' })).toBe('Nada por mostrar aquí.');
    expect(fraseDePedidos({ cantidad: 1, grupo: 'por_confirmar' })).toBe('1 pedido espera tu confirmación.');
    expect(fraseDePedidos({ cantidad: 4, grupo: 'por_confirmar' })).toBe('4 pedidos esperan tu confirmación.');
    expect(fraseDePedidos({ cantidad: 2, grupo: 'cerrados', dias: 30 })).toBe('2 pedidos entregados o cancelados, de los últimos 30 días.');
    expect(fraseDePedidos({ cantidad: 3, grupo: 'todos', buscar: 'ana' })).toBe('3 pedidos con ese texto.');
  });

  it('si la lista está cortada en el tope, lo dice en vez de callarlo', () => {
    expect(fraseDePedidos({ cantidad: TOPE_DE_PEDIDOS, grupo: 'cerrados', dias: 30 })).toContain('elige un día o busca para ver los demás');
    expect(fraseDePedidos({ cantidad: TOPE_AL_BUSCAR, grupo: 'todos', buscar: 'ana' })).toContain('escribe algo más preciso');
    expect(fraseDePedidos({ cantidad: TOPE_AL_BUSCAR - 1, grupo: 'todos', buscar: 'ana' })).toBe('49 pedidos con ese texto.');
    // El tope es el de la base: si cambia allá, la frase dejaría de avisar.
    const repositorio = readFileSync(new URL('../src/repositorio.ts', import.meta.url), 'utf8');
    expect(repositorio).toContain(`filtro.limite ?? ${TOPE_DE_PEDIDOS}`);
    expect(repositorio).toContain(`buscarPedidos(textoBuscado: string, limite = ${TOPE_AL_BUSCAR})`);
  });
});

describe('cifras de los gráficos (D195)', () => {
  it('los montos cortos dicen "mil" y "M", como se escribe en Chile', () => {
    expect(pesosCortos(500)).toBe('$500');
    expect(pesosCortos(4500)).toBe('$4,5 mil');
    expect(pesosCortos(773_600)).toBe('$774 mil');
    expect(pesosCortos(999_800)).toBe('$1 M');
    expect(pesosCortos(1_240_000)).toBe('$1,2 M');
  });

  it('una lista larga muestra los primeros y pliega el resto, salvo que sobre uno solo', () => {
    const doce = Array.from({ length: 12 }, (_, i) => i);
    expect(partirGrupos(doce)).toEqual({ primeros: [0, 1, 2, 3, 4], resto: [5, 6, 7, 8, 9, 10, 11] });
    expect(partirGrupos(doce.slice(0, 6)).resto).toEqual([]);
    expect(partirGrupos(doce.slice(0, 3))).toEqual({ primeros: [0, 1, 2], resto: [] });
  });
});

// La pantalla de administración separada en módulos (D139). Lo que se ve se comprueba con `npm run pantallas`; aquí, que
// los módulos calcen entre sí y que los formatos sigan dando lo mismo.
const CARPETA = new URL('../panel/admin/', import.meta.url);
const MODULOS = readdirSync(new URL('modulos/', CARPETA)).filter((n) => n.endsWith('.js'));
const leer = (ruta) => readFileSync(new URL(ruta, CARPETA), 'utf8');
const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exportados = (texto) =>
  new Set([...texto.matchAll(/^export (?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/gm)].map((m) => m[1]));
const importados = (texto) =>
  [...texto.matchAll(/^import \{([^}]+)\} from '\/admin\/modulos\/([\w-]+\.js)';/gm)].map((m) => ({
    nombres: m[1]
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean),
    modulo: m[2],
  }));

describe('módulos de la administración (D139)', () => {
  it('cada nombre importado existe en su módulo', () => {
    for (const archivo of ['app.js', ...MODULOS.map((n) => `modulos/${n}`)]) {
      for (const { nombres, modulo } of importados(leer(archivo))) {
        expect(MODULOS, `${archivo} importa ${modulo}`).toContain(modulo);
        const hay = exportados(leer(`modulos/${modulo}`));
        for (const nombre of nombres) expect(hay.has(nombre), `${archivo}: ${nombre} de ${modulo}`).toBe(true);
      }
    }
  });

  it('ningún módulo importa la pantalla entera ni cambia una variable de otro', () => {
    for (const nombre of MODULOS) {
      const texto = leer(`modulos/${nombre}`);
      expect(texto, nombre).not.toMatch(/from '\/admin\/app\.js'/);
      const ajenos = importados(texto).flatMap((i) => i.nombres);
      for (const ajeno of ajenos)
        expect(texto, `${nombre} cambia ${ajeno}`).not.toMatch(new RegExp(String.raw`^\s*${escaparRegex(ajeno)}\s*=[^=]`, 'm'));
    }
  });

  it('el comun no depende de las secciones: así no hay importaciones en círculo al arrancar', () => {
    expect(importados(leer('modulos/comun.js'))).toEqual([]);
    expect(importados(leer('modulos/formatos.js')).map((i) => i.modulo)).toEqual(['comun.js']);
  });

  it('la pantalla sigue cargando un solo archivo, como módulo', () => {
    expect(readFileSync(new URL('index.html', CARPETA), 'utf8')).toContain('<script src="/admin/app.js" type="module"></script>');
  });
});

describe('furgón (D160)', () => {
  it('dice los bidones como se hablan', () => {
    expect(bidonesEnTexto({ '20L': 55, '12L': 0, '10L': 0 })).toBe('55 de 20\u00a0L');
    expect(bidonesEnTexto({ '20L': 55, '12L': 2, '10L': 1 })).toBe('55 de 20\u00a0L, 2 de 12\u00a0L y 1 de 10\u00a0L');
    expect(bidonesEnTexto({ '20L': 0, '12L': 0, '10L': 0 })).toBe('ninguno');
  });
});

describe('pantalla Bot (D157)', () => {
  const AHORA = Date.UTC(2026, 11, 16, 13, 0);
  const latido = (cambios) => ({ en: AHORA / 1000 - 180, modo: 'lista', numeros: 2, encendido: true, ...cambios });

  it('dice en una línea cómo está el bot', () => {
    expect(frasesDelBot(latido(), AHORA)).toMatchObject({ texto: 'El bot contesta solo a 2 números de prueba', tono: 'tranquila' });
    expect(frasesDelBot(latido({ modo: 'copiloto' }), AHORA).texto).toContain('sin contestarles');
    expect(frasesDelBot(latido({ modo: 'todos', numeros: null }), AHORA).texto).toBe('El bot contesta a todos los clientes');
    expect(frasesDelBot(latido({ encendido: false }), AHORA)).toMatchObject({ texto: 'El bot está apagado', tono: 'con-algo' });
    expect(frasesDelBot(latido({ en: AHORA / 1000 - 3600 }), AHORA)).toMatchObject({ tono: 'urgente' });
    expect(frasesDelBot(null, AHORA).tono).toBe('tranquila');
    expect(frasesDelBot(latido(), AHORA, { en: AHORA / 1000 - 600, quien: 'operadora@brunen.test' })).toMatchObject({
      texto: 'El bot está en pausa',
      tono: 'urgente',
    });
  });

  it('el acierto se calcula solo con lo revisado', () => {
    expect(aciertoDelBot({ bien: 0, mal: 0 })).toBeNull();
    expect(aciertoDelBot({ bien: 27, mal: 3 })).toBe('27 de 30 bien (90 %)');
  });
});

describe('formatos del panel', () => {
  it('fechas', () => {
    expect(fechaLarga('2026-10-29')).toBe('jueves 29 de octubre');
    expect(fechaLarga('sin fecha')).toBe('sin fecha');
    expect(sumarDias('2026-10-31', 1)).toBe('2026-11-01');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('teléfonos ficticios', () => {
    expect(telefonoLegible('56911112222')).toBe('+56 9 1111 2222');
    expect(telefonoLegible('+1 555 0100')).toBe('+15550100');
    expect(telefonoLegible('')).toBe('');
  });

  it('total de un pedido: null si falta un precio', () => {
    expect(
      totalDe([
        { precioUnitario: 3300, cantidad: 2 },
        { precioUnitario: 2400, cantidad: 1 },
      ]),
    ).toBe(9000);
    expect(totalDe([{ precioUnitario: null, cantidad: 2 }])).toBeNull();
    expect(totalDe([])).toBeNull();
  });

  it('los estados se leen en palabras', () => {
    expect(humanizarEstados('Pendiente_Confirmacion → Confirmado')).not.toContain('_');
  });

  it('lo que hizo el bot se distingue de lo que hizo una persona (D145)', () => {
    expect(quienHizo('bot')).toBe('el bot, solo');
    expect(quienHizo('operadora@brunen.test')).toBe('operadora@brunen.test');
    expect(quienHizo('')).toBe('');
  });
});

describe('instalar el panel en el celular (D141)', () => {
  it('dice lo que corresponde a cada teléfono', () => {
    expect(textoDeInstalacion({ instalado: true, hayOferta: true, iphone: true })).toMatch(/desde su ícono/);
    expect(textoDeInstalacion({ instalado: false, hayOferta: true, iphone: false })).toMatch(/pantalla de inicio/);
    expect(textoDeInstalacion({ instalado: false, hayOferta: false, iphone: true })).toMatch(/Compartir ▸ Agregar a pantalla de inicio/);
    expect(textoDeInstalacion({ instalado: false, hayOferta: false, iphone: false })).toMatch(/Chrome/);
  });

  it('reconoce el iPhone y el iPad, que se presenta como Mac', () => {
    expect(esIPhone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(esIPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(esIPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(esIPhone('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5)).toBe(false);
  });
});

describe('llegar desde una notificación (D152)', () => {
  it('la dirección dice qué pestaña abrir, y cualquier otra cosa no cambia nada', () => {
    expect(vistaDeLaDireccion('https://admin.ejemplo.test/admin/#pedidos')).toBe('pedidos');
    expect(vistaDeLaDireccion('#avisos')).toBe('avisos');
    for (const otra of ['', '/admin/', '#', '#equipo', '#<script>', '#pedidos2']) expect(vistaDeLaDireccion(otra), otra).toBeNull();
  });
});

describe('dejar confirmado un pedido anotado a mano', () => {
  it('sin precio o sin dirección queda por confirmar, y dice qué falta', () => {
    expect(loQueFaltaParaConfirmar({ total: 9900, direccion: 'Calle Falsa 123' })).toBe('');
    expect(loQueFaltaParaConfirmar({ total: null, direccion: 'Calle Falsa 123' })).toBe('el precio');
    expect(loQueFaltaParaConfirmar({ total: 9900, direccion: '  ' })).toBe('la dirección');
    expect(loQueFaltaParaConfirmar({ total: null, direccion: '' })).toBe('el precio y la dirección');
  });
});

describe('confirmar varios pedidos a la vez', () => {
  const listo = { estado: 'Pendiente_Confirmacion', total: 9900, direccion: 'Calle Falsa 123' };
  it('solo entran los que no tienen nada que mirar: con precio, con dirección y dentro de la zona', () => {
    expect(seConfirmaJuntoAOtros(listo)).toBe(true);
    expect(seConfirmaJuntoAOtros({ ...listo, total: null })).toBe(false);
    expect(seConfirmaJuntoAOtros({ ...listo, direccion: '' })).toBe(false);
    expect(seConfirmaJuntoAOtros({ ...listo, estado: 'Fuera_de_zona' })).toBe(false);
    expect(seConfirmaJuntoAOtros({ ...listo, estado: 'Confirmado' })).toBe(false);
  });
});

describe('el precio que se sugiere al anotar a mano (D71, D215)', () => {
  const tabla = [
    { tipo: '20L', desde: 1, hasta: 1, precio: 4500 },
    { tipo: '20L', desde: 2, hasta: 3, precio: 3300 },
    { tipo: '20L', desde: 4, hasta: null, precio: 2750 },
    { tipo: '12L', desde: 1, hasta: null, precio: 2400 },
  ];
  const especial = { tipoCliente: 'hogar', precios: { '20L': { precio: 3500, regla: 'especial' } } };
  const local = {
    tipoCliente: 'minimarket',
    precios: { '20L': { precio: 1250, regla: 'mayorista' }, '12L': { precio: 1100, regla: 'mayorista' } },
  };

  it('un hogar o un cliente sin tipo: la lista por tramos, con la cantidad de ese tamaño', () => {
    expect(precioSugerido({ tipo: '20L', cantidad: 3, tipoCliente: 'hogar', condiciones: null, tabla })).toEqual({
      precio: 3300,
      etiqueta: 'Lista',
      explicacion: 'el precio de lista',
    });
    expect(precioSugerido({ tipo: '20L', cantidad: 1, tipoCliente: '', condiciones: null, tabla })?.precio).toBe(4500);
  });

  it('con la ficha: su precio especial en 20 L y la lista en 12 L, como cobra el bot (D214)', () => {
    expect(precioSugerido({ tipo: '20L', cantidad: 4, tipoCliente: 'hogar', condiciones: especial, tabla })).toEqual({
      precio: 3500,
      etiqueta: 'Su precio',
      explicacion: 'el precio de su ficha',
    });
    expect(precioSugerido({ tipo: '12L', cantidad: 2, tipoCliente: 'hogar', condiciones: especial, tabla })?.etiqueta).toBe('Lista');
  });

  it('un minimarket: el mayorista; sin precio en la ficha para ese tamaño, lo escribe la persona', () => {
    expect(precioSugerido({ tipo: '20L', cantidad: 10, tipoCliente: 'minimarket', condiciones: local, tabla })).toEqual({
      precio: 1250,
      etiqueta: 'Mayorista',
      explicacion: 'el precio mayorista',
    });
    expect(precioSugerido({ tipo: '10L', cantidad: 2, tipoCliente: 'minimarket', condiciones: local, tabla })).toBeNull();
    expect(precioSugerido({ tipo: '20L', cantidad: 2, tipoCliente: 'minimarket', condiciones: null, tabla })).toBeNull();
  });

  it('una empresa no se sugiere, y si la persona cambia el tipo en el formulario, la ficha deja de valer', () => {
    expect(precioSugerido({ tipo: '20L', cantidad: 2, tipoCliente: 'empresa', condiciones: null, tabla })).toBeNull();
    expect(precioSugerido({ tipo: '20L', cantidad: 2, tipoCliente: 'hogar', condiciones: local, tabla })?.etiqueta).toBe('Lista');
    expect(precioSugerido({ tipo: '20L', cantidad: 2, tipoCliente: 'empresa', condiciones: especial, tabla })).toBeNull();
  });
});
