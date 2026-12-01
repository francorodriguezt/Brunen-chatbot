// El entorno del panel (src/panel/index.ts) contra wrangler.panel.toml, con la administración incluida (D138).
import type { EntornoPanel } from '../../src/panel/index';
import { nada, type Distintos, type Faltan } from '../comparar';

nada<Faltan<EnvWranglerPanel, EntornoPanel>>();
nada<Distintos<EnvWranglerPanel, EntornoPanel>>();
nada<Faltan<Cloudflare.AdminEnv, EntornoPanel>>();
nada<Distintos<Cloudflare.AdminEnv, EntornoPanel>>();
