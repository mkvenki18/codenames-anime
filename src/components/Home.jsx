import { useState } from "react";

export default function Home({ initialName, initialCode, busy, onCreate, onJoin }) {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(initialCode);
  const cleanName = name.trim();
  const nameOk = cleanName.length > 0 && cleanName.length <= 20;

  return (
    <div className="empty-state home">
      <div className="empty-title">
        <span className="gold">Anime</span> Codenames
      </div>

      <div className="home-card">
        <label className="field-label" htmlFor="username">Choose a username</label>
        <input
          id="username"
          className="join-input"
          placeholder="Your name"
          maxLength={20}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!initialName}
        />

        <button
          className="btn btn-primary btn-lg"
          disabled={!nameOk || busy}
          onClick={() => onCreate(cleanName)}
        >
          {busy ? "Please wait…" : "Create lobby"}
        </button>

        <div className="home-divider"><span>or join with a code</span></div>

        <div className="join-row">
          <input
            className="join-input"
            placeholder="ex: K7QXR"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && nameOk && code.trim() && onJoin(cleanName, code)}
            autoFocus={!!initialName && !!initialCode}
          />
          <button
            className="btn btn-ghost"
            disabled={!nameOk || !code.trim() || busy}
            onClick={() => onJoin(cleanName, code)}
          >
            Join lobby
          </button>
        </div>
        {!nameOk && <p className="hint">Pick a username to create or join a lobby.</p>}
      </div>
    </div>
  );
}
