import fs from "fs";
import path from "path";
import { MatchError, playerName } from "./arcade-match";

/** Spiele für eine Person, bei denen eine Punktzahl etwas aussagt. */
export const RANKED = ["flyer", "catcher", "flakes", "snowman", "stacker", "rhythm", "rhythm_stille", "rhythm_tannen", "rhythm_weihnachtsmann", "rhythm_merry", "rhythm_joy", "merge", "snake", "blocks", "sled", "pong", "ninja"];
const SHOWN = 3, KEPT = 20, LIMIT = 100000;

export interface Score { name: string; score: number }

/** Bestenliste der Games: je Spiel und Name zählt nur das beste Ergebnis. */
export function createScores(file: string) {
  let lists: Record<string, Score[]> = {};
  try {
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const game of RANKED) { if (Array.isArray(stored[game])) { lists[game] = stored[game]; } }
  } catch { lists = {}; }
  const top = (game: string) => (lists[game] || []).slice(0, SHOWN);
  return {
    top,
    all: () => Object.fromEntries(RANKED.filter((game) => lists[game]?.length).map((game) => [game, top(game)])),
    add(game: unknown, name: unknown, score: unknown) {
      if (typeof game !== "string" || !RANKED.includes(game)) { throw new MatchError(400, "Für dieses Spiel gibt es keine Bestenliste."); }
      const who = playerName(name);
      if (!who) { throw new MatchError(400, "Bitte einen Namen eingeben."); }
      if (typeof score !== "number" || !Number.isInteger(score) || score < 1 || score > LIMIT) { throw new MatchError(400, "Keine gültige Punktzahl."); }
      const list = lists[game] || [], known = list.find((entry) => entry.name.toLowerCase() === who.toLowerCase());
      if (known) { known.score = Math.max(known.score, score); } else { list.push({ name: who, score }); }
      lists[game] = list.sort((a, b) => b.score - a.score).slice(0, KEPT);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify(lists));
      fs.renameSync(file + ".tmp", file);
      return top(game);
    }
  };
}
