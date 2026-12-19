import type { BuiltLevel, LevelMeta } from '../../engine/types';
import { CLOCKWORK_META, buildClockworkBelfry } from './clockworkBelfry';
import { BOTANICAL_META, buildBotanicalDome } from './botanicalDome';
import { FROSTLINE_META, buildFrostlineCableway } from './frostlineCableway';
import { HARBOR_META, buildHarborNocturne } from './harborNocturne';
import { EXPRESS_META, buildIronMirageExpress } from './ironMirageExpress';

export interface LevelDef {
  meta: LevelMeta;
  build: (maxAnisotropy: number) => BuiltLevel;
}

export const LEVELS: LevelDef[] = [
  { meta: CLOCKWORK_META, build: buildClockworkBelfry },
  { meta: BOTANICAL_META, build: buildBotanicalDome },
  { meta: FROSTLINE_META, build: buildFrostlineCableway },
  { meta: HARBOR_META, build: buildHarborNocturne },
  { meta: EXPRESS_META, build: buildIronMirageExpress },
];
