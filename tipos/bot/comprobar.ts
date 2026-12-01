// El entorno del bot (src/index.ts) contra wrangler.toml y .dev.vars.example (D138). Lo revisa `npm run typecheck`.
import type { Env } from '../../src/index';
import { nada, type Distintos, type Faltan } from '../comparar';

nada<Faltan<EnvWranglerBot, Env>>();
nada<Distintos<EnvWranglerBot, Env>>();
