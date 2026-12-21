import { useState } from "react";
import { FRANCHISES } from "../franchises";
import { CHARACTER_POOLS, DEFAULT_POOL } from "../generateGame";
import "./NewGameModal.css";

const CURRENT_YEAR = new Date().getFullYear();

export default function NewGameModal({ onConfirm, onClose }) {
  const [yearStart, setYearStart] = useState(1990);
  const [yearEnd, setYearEnd] = useState(2005);
  const [difficulty, setDifficulty] = useState("normal");
  const [franchise, setFranchise] = useState(FRANCHISES[0].id);
  const [pool, setPool] = useState(DEFAULT_POOL);
  const [error, setError] = useState(null);
  const singleAnime = difficulty === "franchise";

  function handleConfirm() {
    if (!singleAnime) {
      if (yearStart >= yearEnd) {
        setError("Start year must be before end year");
        return;
      }
      if (yearEnd - yearStart < 5) {
        setError("Choose at least a 5 years period");
        return;
      }
    }
    onConfirm({
      yearStart,
      yearEnd,
      difficulty,
      franchise: singleAnime ? franchise : null,
      characterPool: pool,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Game settings</h2>
        <p className="modal-sub">
          {singleAnime
            ? "Every character on the board comes from the anime you pick."
            : "Choose the period you want anime characters from."}
        </p>

        <div className="difficulty-select">
          <span className="presets-label">Mode</span>
          <div className="difficulty-options">
            {[
              ["casual", "Casual", "Only popular anime"],
              ["normal", "Normal", "Moderately popular included"],
              ["hardcore", "Hardcore", "No filter, anything goes"],
              ["franchise", "Single anime", "One series only"],
            ].map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                className={`difficulty-btn ${difficulty === value ? "active" : ""}`}
                onClick={() => { setDifficulty(value); setError(null); }}
              >
                <span className="difficulty-label">{label}</span>
                <span className="difficulty-hint">{hint}</span>
              </button>
            ))}
          </div>
        </div>

        {singleAnime ? (
          <>
            <label className="franchise-select">
              <span className="presets-label">Anime</span>
              <select value={franchise} onChange={(e) => setFranchise(e.target.value)}>
                {FRANCHISES.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </label>

            <div className="difficulty-select">
              <span className="presets-label">Characters</span>
              <div className="difficulty-options">
                {Object.entries(CHARACTER_POOLS).map(([value, { label, hint }]) => (
                  <button
                    key={value}
                    type="button"
                    className={`difficulty-btn ${pool === value ? "active" : ""}`}
                    onClick={() => setPool(value)}
                  >
                    <span className="difficulty-label">{label}</span>
                    <span className="difficulty-hint">{hint}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="year-inputs">
              <label>
                <span>From</span>
                <input
                  type="number"
                  min="1960"
                  max={CURRENT_YEAR}
                  value={yearStart}
                  onChange={(e) => setYearStart(parseInt(e.target.value))}
                />
              </label>
              <span className="year-sep">→</span>
              <label>
                <span>To</span>
                <input
                  type="number"
                  min="1960"
                  max={CURRENT_YEAR}
                  value={yearEnd}
                  onChange={(e) => setYearEnd(parseInt(e.target.value))}
                />
              </label>
            </div>

            <div className="presets">
              <span className="presets-label">Presets</span>
              {[
                ["80s", 1980, 1989],
                ["90s", 1990, 1999],
                ["2000s", 2000, 2009],
                ["2010s", 2010, 2019],
                ["Recent", 2020, CURRENT_YEAR],
              ].map(([label, s, e]) => (
                <button
                  key={label}
                  className="preset-btn"
                  onClick={() => { setYearStart(s); setYearEnd(e); setError(null); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {error && <p className="modal-error">{error}</p>}

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleConfirm}>
            Start game
          </button>
        </div>
      </div>
    </div>
  );
}
