import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type LeaderboardEntry = {
  teamName: string;
  totalPoints: number;
  rank: number;
};

type LeaderboardState =
  | { status: 'loading' }
  | { status: 'success'; leaderboard: LeaderboardEntry[] }
  | { status: 'error'; message: string };

export default function Leaderboard() {
  const [state, setState] = useState<LeaderboardState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    getJson<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard')
      .then(({ leaderboard }) => {
        if (active) setState({ status: 'success', leaderboard });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const detail = error instanceof Error ? error.message : 'Please try again.';
        setState({ status: 'error', message: `Unable to load leaderboard. ${detail}` });
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">Leaderboard</h2>
        <p>Compare team point totals.</p>
        {state.status === 'loading' && <p role="status">Loading leaderboard...</p>}
        {state.status === 'error' && <p role="alert">{state.message}</p>}
        {state.status === 'success' && state.leaderboard.length === 0 && (
          <p>No leaderboard rankings yet.</p>
        )}
        {state.status === 'success' && state.leaderboard.length > 0 && (
          <ol className="list-group list-group-numbered">
            {state.leaderboard.map((entry) => (
              <li className="list-group-item" key={entry.rank}>
                <strong>{entry.teamName}</strong>
                <span className="ms-2">{entry.totalPoints} points</span>
                <span className="visually-hidden">, rank {entry.rank}</span>
                <span aria-hidden="true" className="float-end">Rank {entry.rank}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
