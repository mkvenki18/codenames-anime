// Pure game-state transitions. Every function takes the current `game` object
// (as stored in codenames_lobbies.game) and returns a NEW object, or throws an
// Error with a user-facing message when the move is not allowed.
//
// `me` is the acting player: { player_id, name, team, is_spymaster }.

// Standard Codenames rule: a clue for N lets the team guess up to N + 1 cards.
// Set to 0 if the clue number should be the exact number of guesses.
export const BONUS_GUESS = 1;

export const UNLIMITED = "inf";

export const otherTeam = (team) => (team === "blue" ? "red" : "blue");

export function createGameState(generated, startingTeam) {
  // generateGame always gives blue 9 cards; the starting team must have 9.
  const colors =
    startingTeam === "blue"
      ? generated.grid_colors
      : generated.grid_colors.map((c) => (c === "blue" ? "red" : c === "red" ? "blue" : c));

  return {
    year_start: generated.year_start,
    year_end: generated.year_end,
    difficulty: generated.difficulty,
    franchise: generated.franchise ?? null,
    characters: generated.characters,
    colors,
    revealed: Array(colors.length).fill(false),
    marks: Array.from({ length: colors.length }, () => []), // player_ids per card
    starting_team: startingTeam,
    turn: startingTeam,
    phase: "clue", // 'clue' | 'guess'
    clue: null, // { word, number }
    guesses_left: null, // number, or null = unlimited
    winner: null, // 'blue' | 'red'
    win_reason: null, // 'cards' | 'assassin'
    log: [],
  };
}

export function remaining(game, team) {
  return game.colors.filter((c, i) => c === team && !game.revealed[i]).length;
}

export function canGiveClue(game, me) {
  return (
    !!me && !game.winner && game.phase === "clue" && me.team === game.turn && me.is_spymaster
  );
}

export function canGuess(game, me) {
  return (
    !!me && !game.winner && game.phase === "guess" && me.team === game.turn && !me.is_spymaster
  );
}

export function canMark(game, me) {
  return !!me && !game.winner && !!me.team && !me.is_spymaster;
}

function endTurn(game) {
  return { ...game, turn: otherTeam(game.turn), phase: "clue", clue: null, guesses_left: null };
}

export function giveClue(game, me, word, number) {
  if (!canGiveClue(game, me)) throw new Error("It's not your turn to give a clue.");
  const clean = word.trim();
  if (!clean) throw new Error("Type a clue first.");
  if (clean.length > 40) throw new Error("Clue is too long.");
  const unlimited = number === UNLIMITED || number === 0;
  if (!unlimited && !(Number.isInteger(number) && number >= 1 && number <= 9)) {
    throw new Error("Pick a number of guesses.");
  }
  return {
    ...game,
    phase: "guess",
    clue: { word: clean, number },
    guesses_left: unlimited ? null : number + BONUS_GUESS,
    log: [...game.log, { t: "clue", team: me.team, by: me.name, word: clean, number }],
  };
}

export function revealCard(game, me, index) {
  if (!canGuess(game, me)) throw new Error("It's not your turn to guess.");
  if (game.revealed[index]) return game;

  const color = game.colors[index];
  const revealed = [...game.revealed];
  revealed[index] = true;
  const marks = [...game.marks];
  marks[index] = [];

  let next = {
    ...game,
    revealed,
    marks,
    log: [
      ...game.log,
      { t: "guess", team: me.team, by: me.name, card: game.characters[index].name, color },
    ],
  };

  if (color === "black") {
    return { ...next, winner: otherTeam(me.team), win_reason: "assassin" };
  }
  for (const team of ["blue", "red"]) {
    if (remaining(next, team) === 0) return { ...next, winner: team, win_reason: "cards" };
  }

  if (color !== me.team) return endTurn(next);

  if (next.guesses_left !== null) {
    next = { ...next, guesses_left: next.guesses_left - 1 };
    if (next.guesses_left <= 0) return endTurn(next);
  }
  return next;
}

export function endGuessing(game, me) {
  if (!canGuess(game, me)) throw new Error("It's not your turn.");
  return endTurn({ ...game, log: [...game.log, { t: "pass", team: me.team, by: me.name }] });
}

export function toggleMark(game, me, index) {
  if (!canMark(game, me) || game.revealed[index]) return game;
  const marks = [...game.marks];
  const current = marks[index] || [];
  marks[index] = current.includes(me.player_id)
    ? current.filter((id) => id !== me.player_id)
    : [...current, me.player_id];
  return { ...game, marks };
}
