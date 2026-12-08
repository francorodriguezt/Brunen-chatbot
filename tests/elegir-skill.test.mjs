import { describe, expect, it } from 'vitest';
import { recordatorio, sugerir } from '../scripts/elegir-skill.mjs';

const skills = (texto) => sugerir(texto).flatMap((s) => s.skills);

describe('elegir la skill según lo que pide Franco (D147)', () => {
  it.each([
    ['el bot no responde, sale un error', 'superpowers:systematic-debugging'],
    ['publica todo', 'engineering:deploy-checklist'],
    ['cambia el botón del panel', 'impeccable:impeccable'],
    ['haz una REVISIÓN y busca mejoras', 'code-review'],
    ['¿es seguro el webhook?', 'security-review'],
    ['agrega una función nueva al bot', 'superpowers:test-driven-development'],
    ['el bot no entendió el mensaje de un cliente', 'ecc:regex-vs-llm-structured-text'],
    ['el panel está lento', 'cloudflare:workers-profiling'],
    ['investiga cuánto cobra Meta', 'anthropic-skills:deep-research'],
    ['hazme un excel', 'anthropic-skills:xlsx'],
    ['ayúdame con un ensayo para la universidad', 'ecc:article-writing'],
    ['fallaron las pruebas', 'superpowers:systematic-debugging'],
    ['arregla el precio', 'superpowers:systematic-debugging'],
    ['publícala', 'engineering:deploy-checklist'],
    ['hay que desplegar', 'engineering:deploy-checklist'],
    ['créalo', 'superpowers:brainstorming'],
    ['quiero avisos nuevos', 'superpowers:brainstorming'],
    ['lo de hoy', 'coach-lo-de-hoy:coach-lo-de-hoy'],
  ])('"%s" sugiere %s', (texto, esperada) => {
    expect(skills(texto)).toContain(esperada);
  });

  it('una palabra que solo contiene otra no cuenta ("terror" no es un error)', () => {
    expect(skills('me dio terror')).toEqual([]);
  });

  it('propone tres situaciones como máximo', () => {
    expect(sugerir('error al publicar el panel: revisa la seguridad, la base de datos y el excel').length).toBe(3);
  });

  it('nunca propone las que solo puede lanzar Franco', () => {
    const todas = skills('sube a github, abre un pull request y publica');
    expect(todas).not.toContain('ship');
    expect(todas).not.toContain('steward');
  });
});

describe('el recordatorio que ve Claude en cada mensaje', () => {
  it('un "sí, continúa" también lo recibe, porque ahí es donde se olvidaba', () => {
    expect(recordatorio('si, continúa')).toContain('superpowers:verification-before-completion');
    expect(recordatorio('si, continúa')).toContain('ListSkills');
  });

  it('no repite lo que escribió Franco', () => {
    expect(recordatorio('error con el cliente Ana Prueba +56912345678')).not.toMatch(/Ana|56912345678/);
  });

  it.each(['', '   ', '/compact', '<ci-monitor-event>algo</ci-monitor-event>'])('no dice nada ante "%s"', (texto) => {
    expect(recordatorio(texto)).toBe('');
  });

  it('un texto pegado por Franco sí cuenta', () => {
    expect(recordatorio('<pasted_content>algo</pasted_content> arregla esto')).toContain('algo falla');
  });

  it('un mensaje que no es texto no lo rompe', () => {
    expect(recordatorio(undefined)).toBe('');
  });
});
