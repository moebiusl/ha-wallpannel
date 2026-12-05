/**
 * Brettspiele auf zwei iPads. Der Stand liegt nur im Speicher; geprüft wird jeder Zug hier.
 */
import crypto from "crypto";

const BOARDS: Record<string, { cols: number; rows: number; need: number; gravity: boolean }> = {
  tictactoe: { cols: 3, rows: 3, need: 3, gravity: false },
  four: { cols: 7, rows: 6, need: 4, gravity: true }
};
const INVITE_MS = 2 * 60000, IDLE_MS = 10 * 60000, MAX = 20;

/** Namen aus der Spielerwahl: ohne Steuer- und Markup-Zeichen, höchstens 14 lang. */
export const playerName = (value: unknown) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, "").trim().slice(0, 14) : "";

export class MatchError extends Error { constructor(public status: number, message: string) { super(message); } }

interface Match { id: string; game: string; host: string; guest: string; hostName: string; names: [string, string]; cells: number[]; turn: 1 | 2; winner: number; over: boolean; joined: boolean; ended: boolean; made: number; touched: number }

export function createMatches(clock: () => number = Date.now) {
  const matches = new Map<string, Match>();
  function sweep(): void {
    for (const [id, m] of matches) { if (clock() - m.touched > IDLE_MS || !m.joined && clock() - m.made > INVITE_MS) { matches.delete(id); } }
  }
  function get(id: unknown, tablet: string): Match {
    sweep();
    const found = matches.get(String(id));
    if (!found || found.host !== tablet && found.guest !== tablet) { throw new MatchError(404, "Dieses Spiel gibt es nicht mehr."); }
    return found;
  }
  const view = (m: Match, tablet: string) => ({ id: m.id, game: m.game, me: m.host === tablet ? 1 : 2, turn: m.turn, cells: m.cells, winner: m.winner, over: m.over, joined: m.joined, ended: m.ended, names: m.names });
  function create(game: unknown, host: string, guest: string, hostName: string, player?: unknown) {
    sweep();
    const board = Object.prototype.hasOwnProperty.call(BOARDS, String(game)) ? BOARDS[String(game)] : undefined;
    if (!board || !host || !guest || host === guest) { throw new MatchError(400, "Bitte ein anderes iPad auswählen."); }
    // Je iPad nur eine Einladung: eine neue ersetzt die alte.
    for (const [id, m] of matches) { if (m.host === host) { matches.delete(id); } }
    if (matches.size >= MAX) { throw new MatchError(429, "Gerade laufen zu viele Spiele."); }
    const m: Match = { id: crypto.randomBytes(12).toString("hex"), game: String(game), host, guest, hostName, names: [playerName(player), ""], cells: Array(board.cols * board.rows).fill(0), turn: 1, winner: 0, over: false, joined: false, ended: false, made: clock(), touched: clock() };
    matches.set(m.id, m);
    return view(m, host);
  }
  function winnerOf(m: Match): number {
    const { cols, rows, need } = BOARDS[m.game];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const value = m.cells[r * cols + c];
        if (!value) { continue; }
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
          let k = 1;
          while (k < need && r + dr * k >= 0 && r + dr * k < rows && c + dc * k >= 0 && c + dc * k < cols && m.cells[(r + dr * k) * cols + c + dc * k] === value) { k++; }
          if (k === need) { return value; }
        }
      }
    }
    return 0;
  }
  function move(id: unknown, tablet: string, at: unknown) {
    const m = get(id, tablet), me = m.host === tablet ? 1 : 2, board = BOARDS[m.game], cell = Number(at);
    const falls = !board.gravity || cell + board.cols >= m.cells.length || !!m.cells[cell + board.cols];
    if (!m.joined || m.over || m.ended || m.turn !== me || !Number.isInteger(cell) || cell < 0 || cell >= m.cells.length || m.cells[cell] || !falls) { return view(m, tablet); }
    m.cells[cell] = me; m.winner = winnerOf(m); m.over = !!m.winner || m.cells.every(Boolean); m.touched = clock();
    if (!m.over) { m.turn = me === 1 ? 2 : 1; }
    return view(m, tablet);
  }
  return {
    create, move,
    state: (id: unknown, tablet: string) => view(get(id, tablet), tablet),
    join(id: unknown, tablet: string, player?: unknown) { const m = get(id, tablet); if (m.guest === tablet && !m.ended) { m.names = [m.names[0], playerName(player)]; m.joined = true; m.touched = clock(); } return view(m, tablet); },
    leave(id: unknown, tablet: string) { const m = get(id, tablet); m.ended = true; m.joined = true; return view(m, tablet); },
    invitation(tablet: string) {
      sweep();
      const m = [...matches.values()].find((entry) => entry.guest === tablet && !entry.joined && !entry.ended);
      return m ? { id: m.id, game: m.game, from: m.names[0] ? `${m.names[0]} (${m.hostName})` : m.hostName } : null;
    }
  };
}
