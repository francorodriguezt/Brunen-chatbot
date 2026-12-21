import { describe, expect, it } from 'vitest';
import { diceQueNoHayEdificio, direccionEnElPedido, leerDatosDelCliente, leerEdificio, nombreEnElPedido } from '../src/datos';
import { sinComunaAlFinal } from '../src/identidad';

// Todo ficticio. Casos de lo que un cliente nuevo contesta cuando el bot le pide su nombre y su dirección (D37).

describe('leerDatosDelCliente: nombre, dirección y comuna', () => {
  it('separa el nombre cuando va primero, separado por coma', () => {
    expect(leerDatosDelCliente('Juan Pérez, Los Leones 123, Providencia')).toEqual({
      nombre: 'Juan Pérez',
      direccion: 'Los Leones 123, Providencia',
      comuna: { nombre: 'Providencia', atendida: true },
      esDepartamento: false,
      tieneEdificio: false,
    });
  });

  it('separa el nombre cuando cada dato va en su línea (mensajes seguidos)', () => {
    expect(leerDatosDelCliente('Pedro Soto\nCalle Falsa 123\nMacul\nEdificio Torre Norte, depto 12')).toEqual({
      nombre: 'Pedro Soto',
      direccion: 'Calle Falsa 123, Macul, Edificio Torre Norte, depto 12',
      comuna: { nombre: 'Macul', atendida: true },
      esDepartamento: true,
      tieneEdificio: true,
    });
  });

  it('entiende "me llamo" y quita el relleno "vivo en"', () => {
    expect(leerDatosDelCliente('Me llamo Ana Torres, vivo en Av. Irarrázaval 2345 depto 502, Ñuñoa')).toEqual({
      nombre: 'Ana Torres',
      direccion: 'Av. Irarrázaval 2345 depto 502, Ñuñoa',
      comuna: { nombre: 'Ñuñoa', atendida: true },
      esDepartamento: true,
      tieneEdificio: false,
    });
  });

  it('el nombre termina antes de "y vivo en" aunque todo vaya en una sola frase', () => {
    expect(leerDatosDelCliente('Soy María González y vivo en Pasaje Los Alerces 45, La Reina')).toMatchObject({
      nombre: 'María González',
      direccion: 'Pasaje Los Alerces 45, La Reina',
      comuna: { nombre: 'La Reina', atendida: true },
    });
  });

  it('sin una forma segura de separar el nombre, lo deja vacío y conserva todo lo escrito', () => {
    expect(leerDatosDelCliente('Los Leones 123 Providencia')).toMatchObject({ nombre: '', direccion: 'Los Leones 123 Providencia' });
    // Una calle sin número seguida de la comuna no es un nombre.
    expect(leerDatosDelCliente('Irarrázaval, Ñuñoa')).toMatchObject({ nombre: '', direccion: 'Irarrázaval, Ñuñoa' });
  });

  it('acepta solo la comuna', () => {
    expect(leerDatosDelCliente('Providencia')).toMatchObject({
      nombre: '',
      direccion: 'Providencia',
      comuna: { nombre: 'Providencia', atendida: true },
    });
  });

  it('reconoce una comuna fuera de zona', () => {
    expect(leerDatosDelCliente('Sofía Rojas, Camino Real 456, Maipú')?.comuna).toEqual({ nombre: 'Maipú', atendida: false });
  });

  it('una calle con nombre de comuna no cambia la comuna de la dirección (D39)', () => {
    expect(leerDatosDelCliente('Ana Torres, Av. Independencia 1500, Recoleta')).toMatchObject({
      nombre: 'Ana Torres',
      direccion: 'Av. Independencia 1500, Recoleta',
      comuna: { nombre: 'Recoleta', atendida: true },
    });
  });

  it('acepta el lote ("lt 3") en la dirección, como en las parcelas y condominios', () => {
    expect(leerDatosDelCliente('Camino El Alba 1234, Lo Barnechea, lt 3')).toMatchObject({
      direccion: 'Camino El Alba 1234, Lo Barnechea, lt 3',
      comuna: { nombre: 'Lo Barnechea', atendida: true },
    });
  });

  it('ordena los espacios', () => {
    expect(leerDatosDelCliente('  Juan   Pérez ,  Los Leones   123 ,Providencia ')).toMatchObject({
      nombre: 'Juan Pérez',
      direccion: 'Los Leones 123, Providencia',
    });
  });

  it('ignora el saludo del principio y la cortesía del final', () => {
    expect(leerDatosDelCliente('Hola, soy Juan Pérez, vivo en Los Leones 123, depto 45, Providencia, gracias')).toMatchObject({
      nombre: 'Juan Pérez',
      direccion: 'Los Leones 123, depto 45, Providencia',
      esDepartamento: true,
    });
    expect(leerDatosDelCliente('Buenas tardes, Ana Torres, Av. Grecia 1000, Ñuñoa')).toMatchObject({
      nombre: 'Ana Torres',
      direccion: 'Av. Grecia 1000, Ñuñoa',
    });
  });

  it('quita las etiquetas "Dirección:" y "Comuna:" cuando las escriben', () => {
    expect(leerDatosDelCliente('Nombre: Luis Díaz\nDirección: Pasaje 5 #123\nComuna: Macul')).toMatchObject({
      nombre: 'Luis Díaz',
      direccion: 'Pasaje 5 #123, Macul',
      comuna: { nombre: 'Macul', atendida: true },
    });
  });

  it('un guion con espacios separa los datos igual que una coma', () => {
    expect(leerDatosDelCliente('Juan Pérez - Los Leones 123 - Providencia')).toMatchObject({
      nombre: 'Juan Pérez',
      direccion: 'Los Leones 123, Providencia',
    });
  });

  it('detecta el departamento y el edificio por separado', () => {
    expect(leerDatosDelCliente('Los Leones 123 dpto 45, Providencia')).toMatchObject({ esDepartamento: true, tieneEdificio: false });
    expect(leerDatosDelCliente('Los Leones 123, torre B, Providencia')).toMatchObject({ esDepartamento: false, tieneEdificio: true });
  });

  it.each([
    'gracias',
    'ok',
    'hola',
    '20',
    'de 20',
    'soy María',
    'no',
    'quiero 3 bidones de 20 litros',
    'cuánto cuesta el bidón de 12 L en Ñuñoa',
    'necesito 2 bidones para Providencia',
    '20 lts',
    'hoy',
    'mañana a las 10 por favor',
    'para el viernes 30',
  ])('"%s" no es una dirección', (texto) => {
    expect(leerDatosDelCliente(texto)).toBeNull();
  });
});

describe('direccionEnElPedido: la dirección que ya viene dentro del pedido (D128)', () => {
  it('toma el segmento con calle y número, aparte de los bidones', () => {
    expect(direccionEnElPedido('necesito 7 bidones de agua, empresa Prueba, Calle Falsa 277, las condes')).toBe('Calle Falsa 277');
    expect(direccionEnElPedido('Hola\n2 de 20\nAv. Grecia 1234 depto 5')).toBe('Av. Grecia 1234 depto 5');
  });

  it('quita el "vivo en" o el "mi dirección es" que la precede (D148)', () => {
    expect(direccionEnElPedido('hola quiero 2 de 20, soy Pedro, vivo en Calle Los Olmos 123, Ñuñoa')).toBe('Calle Los Olmos 123');
    expect(direccionEnElPedido('2 de 20, mi dirección es Los Aromos 77, Macul')).toBe('Los Aromos 77');
    expect(direccionEnElPedido('necesito 3 de 20, estoy en Av. Grecia 1234 depto 5, Peñalolén')).toBe('Av. Grecia 1234 depto 5');
  });

  it('un "vivo en" sin calle ni número no es una dirección (D148)', () => {
    expect(direccionEnElPedido('quiero 2 de 20, vivo en 5')).toBeNull();
    expect(direccionEnElPedido('quiero 2 de 20, vivo en Ñuñoa')).toBeNull();
  });

  it('no confunde la cantidad, la fecha ni una comuna con una dirección', () => {
    for (const texto of ['7 para Las Condes', 'quiero 2 de 20 para el 15', 'necesito 3 bidones, las condes', 'gracias']) {
      expect(direccionEnElPedido(texto), texto).toBeNull();
    }
  });

  it('en el mismo segmento que los bidones, solo si la calle se nombra como tal, y sin el pedido pegado (D148, D181)', () => {
    // Sin comas, el saludo y la cantidad quedaban pegados a la calle: "Entrega en: hola 4 de 20 Av Grecia 1234 Peñalolén".
    for (const [texto, calle] of [
      ['hola 4 de 20 Av Grecia 1234 Peñalolén', 'Av Grecia 1234'],
      ['mandame 4 de 20 a Av. Grecia 1234', 'Av. Grecia 1234'],
      ['ya, 3 de 20 para calle prueba 456 macul, soy Pedro Prueba', 'calle prueba 456'],
      ['quiero 2 de 20 en Pasaje Los Olmos 12 depto 45 mañana', 'Pasaje Los Olmos 12 depto 45'],
      ['2 de 20 a Av Grecia 123 para el 15', 'Av Grecia 123'],
      ['4 bidones de 20 para av prueba 2020 depto 302 edificio Los Pinos', 'av prueba 2020 depto 302 edificio Los Pinos'],
      ['4 de 20 a calle prueba 20 torre B depto 5 para mañana porfa', 'calle prueba 20 torre B depto 5'],
    ] as const)
      expect(direccionEnElPedido(texto), texto).toBe(calle);
    for (const texto of ['quisiera 3 de 12 Los Olmos 55 Macul', 'dos de veinte Los Aromos 77', '2 de 20 para la calle de siempre'])
      expect(direccionEnElPedido(texto), texto).toBeNull();
  });

  it('el nombre, si lo dice con mayúscula ("soy Ana Prueba")', () => {
    expect(nombreEnElPedido('3 de 20 para calle prueba 456 macul, soy Pedro Prueba')).toBe('Pedro Prueba');
    for (const texto of ['soy de Macul', 'soy nuevo', '2 de 20 porfa', 'soy Macul']) expect(nombreEnElPedido(texto), texto).toBeNull();
    // Con los datos en otra parte del mensaje, la dirección sí se toma.
    expect(direccionEnElPedido('hola 4 de 20, Av Grecia 1234 Peñalolén')).toBe('Av Grecia 1234 Peñalolén');
  });

  it('un texto larguísimo no se analiza', () => {
    expect(direccionEnElPedido(`Calle Falsa 277 ${'x'.repeat(2000)}`)).toBeNull();
  });
});

describe('un mensaje larguísimo no se analiza como dirección ni como edificio (D124)', () => {
  // Sin tope, miles de espacios o puntos seguidos hacían que estas expresiones gastaran casi los 10 ms de CPU.
  it('una respuesta enorme va a una persona', () => {
    expect(leerDatosDelCliente(`Calle Falsa 123, Ñuñoa${' .'.repeat(400)}`)).toBeNull();
    expect(leerEdificio(`Torre Norte${' '.repeat(400)}`)).toBeNull();
  });
  it('una respuesta larga pero normal se sigue leyendo', () => {
    expect(leerDatosDelCliente(`Calle Falsa 123, Ñuñoa, ${'portón azul '.repeat(20)}`)?.comuna?.nombre).toBe('Ñuñoa');
  });
});

describe('leerEdificio', () => {
  it.each([
    ['Torre Norte', 'Torre Norte'],
    ['Edificio Mirador', 'Mirador'],
    ['el edificio se llama Mirador del Sol', 'Mirador del Sol'],
    ['Condominio Los Robles', 'Condominio Los Robles'],
    ['Torre 3', 'Torre 3'],
    ['Torre Norte, gracias', 'Torre Norte'],
  ])('"%s" -> "%s"', (texto, edificio) => {
    expect(leerEdificio(texto)).toBe(edificio);
  });

  it.each([
    'gracias',
    'ok',
    'listo',
    'no',
    'no sé',
    'no tiene',
    'no tiene nombre, gracias',
    'no tengo edificio',
    'es una casa',
    'casa',
    'nada',
    '',
    '   ',
    'quiero 2 bidones de 20',
    'un edificio muy muy muy muy largo de verdad',
    'x'.repeat(41),
  ])('"%s" no es el nombre de un edificio', (texto) => {
    expect(leerEdificio(texto)).toBeNull();
  });
});

describe('diceQueNoHayEdificio: una respuesta válida a "¿cómo se llama el edificio?"', () => {
  it.each([
    'No tiene nombre, gracias',
    'El edificio no tiene nombre',
    'gracias, no tiene',
    'no sé',
    'sin nombre',
    'No hay',
    'es una casa',
    'nada',
  ])('"%s" dice que no hay nombre', (texto) => {
    expect(diceQueNoHayEdificio(texto)).toBe(true);
  });

  it.each(['Torre Norte', 'Edificio Mirador', 'gracias', 'ok', 'quiero 2 bidones de 20', 'no quiero 2 bidones', ''])(
    '"%s" no lo dice',
    (texto) => {
      expect(diceQueNoHayEdificio(texto)).toBe(false);
    },
  );
});

describe('sinComunaAlFinal (D164): la comuna va en su propia columna', () => {
  it.each([
    ['Pasaje Imaginario 77 depto 12, La Reina', 'La Reina', 'Pasaje Imaginario 77 depto 12'],
    ['Av. Grecia 1000 nunoa', 'Ñuñoa', 'Av. Grecia 1000'],
    ['Merced 22, Santiago', 'Santiago Centro', 'Merced 22'],
    ['Avenida Macul 100, Macul.', 'Macul', 'Avenida Macul 100'],
    ['Avenida Las Condes', 'Las Condes', 'Avenida Las Condes'],
    ['La Reina', 'La Reina', 'La Reina'],
    ['Calle 1, Macul', '', 'Calle 1, Macul'],
    ['Calle Falsa 123, Macul, torre B', 'Macul', 'Calle Falsa 123, Macul, torre B'],
  ])('%s + %s → %s', (direccion, comuna, limpia) => expect(sinComunaAlFinal(direccion, comuna)).toBe(limpia));
});
