import React, { useState } from "react";
import { useStore } from "../core/store";
import { runProjectSearch, segmentsFor } from "../core/search";

export default function SearchPanel() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const openFile = useStore((st) => st.openFile);

  const run = async (e) => {
    e?.preventDefault();
    setSearched(true);
    setResults(await runProjectSearch(query));
  };

  return (
    <div className="search-panel">
      <form onSubmit={run} className="search-form">
        <input
          className="search-input"
          autoFocus
          placeholder="Search in project…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="btn primary" type="submit">Find</button>
      </form>
      <div className="search-results">
        {searched && !results.length && <div className="exp-empty">No matches for “{query}”.</div>}
        {results.map((r, i) => (
          <button key={i} className="search-hit" onClick={() => openFile(r.fileId)} title={`${r.path}:${r.line}`}>
            <div className="hit-path">{r.path}:{r.line}</div>
            <div className="hit-line">
              {segmentsFor(r.text, query).map((seg, j) =>
                seg.hit ? <mark key={j}>{seg.text}</mark> : <span key={j}>{seg.text}</span>
              )}
            </div>
          </button>
        ))}
        {results.length > 0 && <div className="search-count">{results.length} match(es)</div>}
      </div>
    </div>
  );
}
