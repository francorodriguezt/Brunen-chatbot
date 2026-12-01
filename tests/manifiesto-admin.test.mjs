import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// La administración instalable en el celular (D141): su propio manifiesto, que abre directo en /admin/ y no se mezcla con
// la aplicación de la portada y el repartidor.
const leer = (ruta) => readFileSync(new URL(`../panel/${ruta}`, import.meta.url), 'utf8');
const admin = JSON.parse(leer('admin/manifest.webmanifest'));
const publico = JSON.parse(leer('manifest.webmanifest'));

describe('manifiesto de la administración (D141)', () => {
  it('abre y se queda en /admin/, con su propia identidad', () => {
    expect(admin.start_url).toBe('/admin/');
    expect(admin.scope).toBe('/admin/');
    expect(admin.id).toBe('/admin/');
    expect(admin.display).toBe('standalone');
    expect(admin.name).not.toBe(publico.name);
  });

  it('tiene los íconos que piden los teléfonos para instalar (192 y 512) y existen', () => {
    const tamanos = admin.icons.map((i) => i.sizes);
    expect(tamanos).toContain('192x192');
    expect(tamanos).toContain('512x512');
    for (const icono of admin.icons) expect(existsSync(new URL(`../panel${icono.src}`, import.meta.url)), icono.src).toBe(true);
  });

  it('la pantalla de la administración enlaza el suyo, con la sesión de Access', () => {
    const html = leer('admin/index.html');
    expect(html).toContain('<link rel="manifest" href="/admin/manifest.webmanifest" crossorigin="use-credentials" />');
    expect(html).not.toContain('href="/manifest.webmanifest"');
  });

  it('la portada y el repartidor siguen con el público', () => {
    expect(leer('repartidor/index.html')).toContain('href="/manifest.webmanifest"');
    expect(publico.scope).toBe('/');
  });
});
