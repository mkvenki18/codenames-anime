import { useState } from "react";
import Grid from "./Grid";
import {
  UNLIMITED,
  canGiveClue,
  canGuess,
  canMark,
  otherTeam,
  remaining,
} from "../gameLogic";
import "./Game.css";

const TEAM_LABEL = { blue: "Blue", red: "Red" };
const TEAM_EMOJI = { blue: "🔵", red: "🔴" };

function numberLabel(n) {
  return n === UNLIMITED ? "∞" : String(n);
}

function TeamPanel({ team, game, players, online, me }) {
  const members = players.filter((p) => p.team === team);
  const spymaster = members.find((p) => p.is_spymaster);
  const operatives = members.filter((p) => !p.is_spymaster);
  const active = !game.winner && game.turn === team;

  const nameEl = (p) => (
    <li key={p.player_id} className={online.has(p.player_id) ? "" : "offline"}>
      {p.name}
      {p.player_id === me?.player_id && <span className="you"> (you)</span>}
    </li>
  );

  return (
    <aside className={`team-panel team-${team} ${active ? "active" : ""}`}>
      <div className="team-panel-head">
        <span>{TEAM_LABEL[team]}</span>
        <span className="team-remaining">{remaining(game, team)}</span>
      </div>
      <h4>Spymaster</h4>
      <ul>{spymaster ? nameEl(spymaster) : <li className="offline">—</li>}</ul>
      <h4>Operatives</h4>
      <ul>{operatives.length ? operatives.map(nameEl) : <li className="offline">—</li>}</ul>
    </aside>
  );
}

function ClueForm({ onSubmit, busy }) {
  const [word, setWord] = useState("");
  const [number, setNumber] = useState(1);

  function submit(e) {
    e.preventDefault();
    if (!word.trim()) return;
    onSubmit(word, number);
  }

  return (
    <form className="clue-form" onSubmit={submit}>
      <input
        className="clue-input"
        placeholder="Type your clue"
        maxLength={40}
        value={word}
        onChange={(e) => setWord(e.target.value)}
        autoFocus
      />
      <select
        className="clue-number"
        value={number}
        onChange={(e) => {
          const v = e.target.value;
          setNumber(v === UNLIMITED ? UNLIMITED : parseInt(v, 10));
        }}
        aria-label="Number of cards"
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0, UNLIMITED].map((n) => (
          <option key={n} value={n}>{numberLabel(n)}</option>
        ))}
      </select>
      <button className="btn btn-primary" type="submit" disabled={busy || !word.trim()}>
        Give clue
      </button>
    </form>
  );
}

function statusText(game, me) {
  const team = TEAM_LABEL[game.turn];
  if (game.phase === "clue") {
    if (canGiveClue(game, me)) return "Your turn — give your team a clue.";
    return `${team} spymaster is thinking of a clue…`;
  }
  if (canGuess(game, me)) return "Your team is guessing — click a card.";
  return `${team} team is guessing…`;
}

function LogEntry({ entry }) {
  const team = <span className={`log-team log-${entry.team}`}>{entry.by}</span>;
  if (entry.t === "clue") {
    return (
      <li>
        {team} gave clue <strong>{entry.word}</strong> · {numberLabel(entry.number)}
      </li>
    );
  }
  if (entry.t === "guess") {
    return (
      <li>
        {team} picked <strong>{entry.card}</strong>{" "}
        <span className={`log-color color-chip-${entry.color}`} />
      </li>
    );
  }
  return <li>{team} ended guessing</li>;
}

export default function Game({
  game,
  players,
  online,
  me,
  busy,
  onClue,
  onReveal,
  onMark,
  onEndGuessing,
  onBackToLobby,
}) {
  // Marks are only shown to the marker's own team (spymaster included).
  // Players with no team (spectators) see none.
  const teammateNames = Object.fromEntries(
    players.filter((p) => me?.team && p.team === me.team).map((p) => [p.player_id, p.name])
  );
  const markers = game.marks.map((ids) =>
    (ids || []).map((id) => teammateNames[id]).filter(Boolean)
  );
  const showColors = !!me?.is_spymaster || !!game.winner;
  const guessing = canGuess(game, me);

  return (
    <div className="game">
      {game.winner ? (
        <div className={`game-over team-bg-${game.winner}`}>
          <div className="game-over-title">
            {TEAM_EMOJI[game.winner]} {TEAM_LABEL[game.winner]} team wins!
          </div>
          <div className="game-over-reason">
            {game.win_reason === "assassin"
              ? `${TEAM_LABEL[otherTeam(game.winner)]} team picked the assassin.`
              : "All of their characters were found."}
          </div>
          <button className="btn btn-primary btn-lg" onClick={onBackToLobby} disabled={busy}>
            Back to lobby
          </button>
        </div>
      ) : (
        <div className={`turn-banner team-bg-${game.turn}`}>
          <div className="turn-status">{statusText(game, me)}</div>
          {game.phase === "guess" && game.clue && (
            <div className="turn-clue">
              <span className="clue-word">{game.clue.word}</span>
              <span className="clue-count">{numberLabel(game.clue.number)}</span>
              <span className="guesses-left">
                {game.guesses_left === null
                  ? "Unlimited guesses"
                  : `${game.guesses_left} guess${game.guesses_left === 1 ? "" : "es"} left`}
              </span>
            </div>
          )}
          {canGiveClue(game, me) && <ClueForm onSubmit={onClue} busy={busy} />}
          {guessing && (
            <button className="btn btn-ghost" onClick={onEndGuessing} disabled={busy}>
              End guessing
            </button>
          )}
          {!me?.team && <div className="spectator-note">You are spectating.</div>}
        </div>
      )}

      <div className="game-body">
        <TeamPanel team="blue" game={game} players={players} online={online} me={me} />
        <div className="game-center">
          <Grid
            characters={game.characters}
            colors={game.colors}
            revealed={game.revealed}
            markers={markers}
            showColors={showColors}
            canReveal={guessing && !busy}
            canMark={canMark(game, me)}
            onReveal={onReveal}
            onMark={onMark}
          />
          {canMark(game, me) && !game.winner && (
            <p className="mark-hint">Right-click a card to mark it for your team without revealing it.</p>
          )}
        </div>
        <TeamPanel team="red" game={game} players={players} online={online} me={me} />
      </div>

      {game.log.length > 0 && (
        <section className="game-log">
          <h4>Game log</h4>
          <ol>
            {[...game.log].reverse().map((entry, i) => (
              <LogEntry key={game.log.length - i} entry={entry} />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
