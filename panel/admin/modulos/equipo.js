/** Equipo: quién puede entrar y con qué clave. Parte de la pantalla de administración (D139). */

import { $, boton, h } from '/admin/modulos/comun.js';
import { cuando, formatoHora } from '/admin/modulos/formatos.js';
import { pintarInstalacion } from '/admin/modulos/instalar.js';
import { pintarPush } from '/admin/modulos/push.js';
import { abrirDialogoDeUsuario, cambiarEstadoDePersona, cerrarSesiones, mostrarEstadoDelRespaldo } from '/admin/modulos/respaldo.js';
import { api } from '/admin/modulos/servidor.js';

// ---- Equipo: quién puede entrar y con qué clave ----

export const ROLES = { administrador: ['Administrador', 'azul'], repartidor: ['Repartidor', 'verde'] };

export function tarjetaDePersona(persona) {
  const [rol, color] = ROLES[persona.rol] ?? [persona.rol, ''];
  const abiertos =
    persona.dispositivos === 0
      ? 'Ningún dispositivo con la sesión abierta'
      : `${persona.dispositivos} ${persona.dispositivos === 1 ? 'dispositivo' : 'dispositivos'} con la sesión abierta`;
  const situacion = !persona.activo
    ? 'Desactivado: no puede entrar.'
    : persona.bloqueadoHasta
      ? `Bloqueado hasta las ${formatoHora.format(new Date(persona.bloqueadoHasta * 1000))} por varios intentos con una clave equivocada. Cambiarle la clave quita el bloqueo.`
      : '';
  const acciones = [];
  if (persona.soyYo) {
    acciones.push(boton('Cambiar mi clave', 'boton', () => abrirDialogoDeUsuario(persona)));
    if (persona.dispositivos > 1) acciones.push(boton('Cerrar mis otros dispositivos', 'boton', () => void cerrarSesiones(persona)));
  } else if (persona.rol === 'repartidor') {
    acciones.push(boton('Cambiar clave', 'boton', () => abrirDialogoDeUsuario(persona)));
    if (persona.dispositivos > 0) acciones.push(boton('Cerrar sus sesiones', 'boton', () => void cerrarSesiones(persona)));
    acciones.push(
      persona.activo
        ? boton('Desactivar', 'boton boton-peligro', () => void cambiarEstadoDePersona(persona, false))
        : boton('Activar', 'boton boton-principal', () => void cambiarEstadoDePersona(persona, true)),
    );
  }
  return h(
    'article',
    { clase: 'tarjeta persona' },
    h(
      'div',
      { clase: 'tarjeta-cabecera' },
      h('span', { clase: 'persona-nombre' }, persona.nombre, persona.soyYo ? ' (tú)' : ''),
      h('span', { clase: `insignia ${color}` }, rol),
    ),
    h(
      'div',
      { clase: 'datos' },
      h('span', {}, h('b', {}, 'RUT '), persona.rut),
      h('span', {}, abiertos),
      persona.ultimoUso ? h('span', {}, `Último uso: ${cuando(persona.ultimoUso)}`) : null,
    ),
    situacion ? h('p', { clase: 'revision' }, situacion) : null,
    acciones.length > 0
      ? h('div', { clase: 'acciones' }, acciones)
      : h('p', { clase: 'suave' }, 'Su clave y sus dispositivos los administra esa persona.'),
  );
}

export async function cargarEquipo() {
  const { usuarios } = await api('/api/usuarios');
  $('lista-equipo').replaceChildren(...usuarios.map(tarjetaDePersona));
  void mostrarEstadoDelRespaldo();
  void pintarPush();
  pintarInstalacion();
}
