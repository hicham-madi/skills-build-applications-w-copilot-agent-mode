import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type WorkoutSuggestion = {
  _id?: string;
  title: string;
  focus?: string;
  minutes?: number;
  difficulty?: string;
  reason: string;
};

type WorkoutState =
  | { status: 'loading' }
  | { status: 'success'; suggestions: WorkoutSuggestion[] }
  | { status: 'error'; message: string };

const userEmail = 'mona@example.com';

export default function Workouts() {
  const [state, setState] = useState<WorkoutState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    getJson<{ suggestions: WorkoutSuggestion[] }>(
      `/api/workouts/suggestions/${encodeURIComponent(userEmail)}`,
    )
      .then(({ suggestions }) => {
        if (active) setState({ status: 'success', suggestions });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const detail = error instanceof Error ? error.message : 'Please try again.';
        setState({ status: 'error', message: `Unable to load workout suggestions. ${detail}` });
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">Workout suggestions</h2>
        <p>Recommend workouts from activity patterns.</p>
        {state.status === 'loading' && <p role="status">Loading workout suggestions...</p>}
        {state.status === 'error' && <p role="alert">{state.message}</p>}
        {state.status === 'success' && state.suggestions.length === 0 && (
          <p>No workout suggestions available.</p>
        )}
        {state.status === 'success' && state.suggestions.length > 0 && (
          <ul className="list-group">
            {state.suggestions.map((suggestion, index) => (
              <li
                className="list-group-item"
                key={suggestion._id ?? `${suggestion.title}-${index}`}
              >
                <h3 className="h5">{suggestion.title}</h3>
                <p>{suggestion.reason}</p>
                {(suggestion.focus || suggestion.minutes || suggestion.difficulty) && (
                  <p className="mb-0">
                    {[suggestion.focus, suggestion.minutes && `${suggestion.minutes} minutes`, suggestion.difficulty]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
