import { useState } from "react";
import "./Lobby.css";

const TEAMS = [
  { id: "blue", label: "Blue team", emoji: "🔵" },
  { id: "red", label: "Red team", emoji: "🔴" },
];

// The host is the earliest player still in the lobby: the creator, or whoever
// joined next if the creator left / was removed. Players come sorted by join time.
export function getHostId(players) {
  return players[0]?.player_id ?? null;
}

export function startProblems(players) {
  const problems = [];
  for (const { id, label } of TEAMS) {
    const members = players.filter((p) => p.team === id);
    if (!members.some((p) => p.is_spymaster)) problems.push(`${label} needs a spymaster`);
    if (!members.some((p) => !p.is_spymaster)) problems.push(`${label} needs at least one operative`);
  }
  return problems;
}

function PlayerName({ player, me, online, hostId, onKick }) {
  const isOnline = online.has(player.player_id);
  return (
    <li className={`lobby-player ${isOnline ? "" : "offline"}`}>
      <span className={`dot ${isOnline ? "on" : ""}`} title={isOnline ? "Online" : "Offline"} />
      <span className="lobby-player-name">
        {player.name}
        {player.player_id === hostId && <span className="host-badge" title="Host">👑</span>}
        {player.player_id === me?.player_id && <span className="you"> (you)</span>}
      </span>
      {!isOnline && player.player_id !== me?.player_id && (
        <button className="kick" title="Remove offline player" onClick={() => onKick(player.player_id)}>
          ×
        </button>
      )}
    </li>
  );
}

export default function Lobby({
  code,
  players,
  online,
  me,
  starting,
  randomizing,
  onSeat,
  onKick,
  onStart,
  onRandomize,
}) {
  const [copied, setCopied] = useState(false);
  const problems = startProblems(players);
  const spectators = players.filter((p) => !p.team);
  const hostId = getHostId(players);
  const host = players.find((p) => p.player_id === hostId);
  const iAmHost = !!me && me.player_id === hostId;
  const seat = (p) => (
    <PlayerName key={p.player_id} player={p} me={me} online={online} hostId={hostId} onKick={onKick} />
  );

  function copyInvite() {
    const url = new URL(window.location);
    url.search = "";
    url.searchParams.set("lobby", code);
    navigator.clipboard.writeText(url.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="lobby">
      <div className="lobby-code-box">
        <span className="lobby-code-label">Lobby code</span>
        <span className="lobby-code">{code}</span>
        <button className="btn btn-ghost" onClick={copyInvite}>
          {copied ? "✓ Copied" : "📋 Copy invite link"}
        </button>
      </div>

      <div className="lobby-teams">
        {TEAMS.map((team) => {
          const members = players.filter((p) => p.team === team.id);
          const spymaster = members.find((p) => p.is_spymaster);
          const operatives = members.filter((p) => !p.is_spymaster);
          const iAmOperative = me?.team === team.id && !me.is_spymaster;
          const iAmSpymaster = me?.team === team.id && me.is_spymaster;

          return (
            <section key={team.id} className={`lobby-team team-${team.id}`}>
              <h2>{team.emoji} {team.label}</h2>

              <div className="lobby-role">
                <h3>Spymaster</h3>
                {spymaster ? (
                  <ul>{seat(spymaster)}</ul>
                ) : (
                  <p className="empty-seat">Empty</p>
                )}
                {!spymaster && (
                  <button className={`btn btn-${team.id}`} onClick={() => onSeat(team.id, true)}>
                    Become spymaster 🔍
                  </button>
                )}
              </div>

              <div className="lobby-role">
                <h3>Operatives</h3>
                {operatives.length ? (
                  <ul>{operatives.map(seat)}</ul>
                ) : (
                  <p className="empty-seat">Nobody yet</p>
                )}
                {!iAmOperative && (
                  <button className={`btn btn-${team.id}`} onClick={() => onSeat(team.id, false)}>
                    {iAmSpymaster ? "Switch to operative" : "Join as operative"}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <section className="lobby-spectators">
        <h3>Not on a team</h3>
        {spectators.length ? (
          <ul>{spectators.map(seat)}</ul>
        ) : (
          <p className="empty-seat">Everyone has picked a team</p>
        )}
        {me?.team && (
          <button className="btn btn-ghost" onClick={() => onSeat(null, false)}>
            Leave my team
          </button>
        )}
      </section>

      <div className="lobby-start">
        {iAmHost ? (
          <div className="host-actions">
            <button
              className="btn btn-ghost btn-lg"
              disabled={randomizing || !!starting}
              onClick={onRandomize}
              title="Shuffle everyone online into two teams with a random spymaster each"
            >
              {randomizing ? "Shuffling…" : "🔀 Randomize teams"}
            </button>
            <button
              className="btn btn-primary btn-lg"
              disabled={problems.length > 0 || !!starting || randomizing}
              onClick={onStart}
            >
              {starting || "Start game"}
            </button>
          </div>
        ) : (
          <p className="waiting-host">
            Waiting for <strong>{host?.name ?? "the host"}</strong> 👑 to start the game…
          </p>
        )}
        {problems.length > 0 && (
          <ul className="lobby-problems">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
