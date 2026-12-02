import { usePlatformsOfType } from '../Contexts/Platforms_Context';

export interface Platform {
  id: string;
  name: string;
  type: 'bank' | 'broker' | 'exchange' | 'postal' | 'prop_firm';
  logo: string | null;
  website: string | null;
  // De onde veio: `system` (catálogo), `manual` (o admin) ou a API que a mantém (`propfirmmap`)
  source: string;
  syncedAt: string | null;
}

/**
 * As plataformas ativas, só as dos `types` pedidos (sem eles, todas). Vêm da
 * cache do `PlatformsProvider`: cada conjunto de tipos pede-se uma vez.
 */
export const usePlatforms = (types?: Platform['type'][]) => usePlatformsOfType(types);
