# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Keep React views in `octofit-tracker/frontend/src/components`, route them through `App.tsx`, and use `src/api/client.ts` for every API request. Display loading, empty, success, and accessible error states for each capability.
- Logic tier decision: Keep Express route definitions in `octofit-tracker/backend/src/routes/api.ts` and business behavior in explicit functions in `octofit-tracker/backend/src/services/octofitService.ts`. Return deliberate 4xx responses for invalid input and use the shared database configuration.
- Data tier decision: Keep validation and required fields in Mongoose models under `octofit-tracker/backend/src/models`. Persist demo records through stable upserts in `octofit-tracker/backend/src/scripts/seed.ts` without clearing unrelated data or losing an existing demo user's previous-team reconciliation.
- Activity tracking approach: Validate `userId`, `teamId`, `type`, and `minutes`; verify both IDs are well formed and refer to existing records; compute positive `points` and set `occurredAt` when creating an activity. List existing activities without exposing cast or server errors for invalid input.
- Team management approach: Require a team name and mascot, default the members array to empty, and preserve submitted team names and mascots for created and listed teams. Use explicit 400 validation for missing names.
- Leaderboard approach: Aggregate activity `points` by team, sort totals highest first, and return `teamName`, `totalPoints`, and 1-based `rank` entries.
- Workout suggestions approach: Find the seeded user by email, determine a focus from the user's fitness goal or recent activity pattern, and return matching workouts ordered so the first suggestion matches that focus. Include a reason tied to the user's goal or activity and return a deliberate 404 for unknown emails.

## Test plan

Record the commands you run and what each failure means.

- Initial baseline: Backend 1 passed, 8 failed. Frontend 0 passed, 15 failed.
- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Initial result: 1 passed, 4 failed. Failures mean the Mongoose schemas do not yet require fields or the seed contract does not fully satisfy the data contract.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Initial result: 0 passed, 4 failed. Failures mean create handlers, leaderboard aggregation, and user-specific workout suggestions are incomplete.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Initial result: 0 passed, 15 failed. Failures mean the four presentation components have not implemented API loading and rendering, including loading, empty, success, and accessible error states.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Initial result: Passed. It confirms the starter backend compiles, not that the contract behavior is implemented.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Initial result: Passed. It confirms the starter frontend compiles, not that the contract behavior is implemented.
