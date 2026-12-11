export interface MiscGameTarget {
  name: string;
  processNames: string[];
  cmdlineKeywords: string[];
  launchOptionsFile?: string;
}

import gameTargets from "../../data/games/misc-game-targets.json";
export const MISC_GAME_TARGETS: MiscGameTarget[] = gameTargets;