## Devvit Three.js Starter

A starter to build web applications on Reddit's developer platform

- [Devvit](https://developers.reddit.com/): A way to build and deploy immersive games on Reddit
- [Vite](https://vite.dev/): For compiling the webView
- [Three.js](https://threejs.org/): For 3D animations and physics
- [Express](https://expressjs.com/): For backend logic
- [Typescript](https://www.typescriptlang.org/): For type safety

## Getting Started

> Make sure you have Node 22 downloaded on your machine before running!

1. Run `npm create devvit@latest --template=threejs`
2. Go through the installation wizard. You will need to create a Reddit account and connect it to Reddit developers
3. Copy the command on the success page into your terminal

## Commands


## Cursor Integration

This template comes with a pre-configured cursor environment. To get started, [download cursor](https://www.cursor.com/downloads) and enable the `devvit-mcp` when prompted.

## TypeScript Best Practices

Below are concise, practical guidelines for writing clear, maintainable TypeScript code. Use these as a team-style guide when developing in this repository.

- Naming
	- Use camelCase for public variables and functions (e.g. `playerScore`, `getPlayer()`).
  - Use _ at the start of a private variables and functions (e.g. `_playerScore`, `_getPlayer()`).
	- Use PascalCase for types, classes, and enums (e.g. `PlayerInstance`, `GameState`, `WeaponType`).
	- Use UPPER_SNAKE_CASE for constants that are module-wide and immutable (rare).

- Visibility and members
  - Always write `private` and `public` at the start of a variable or function to avoid misunderstandings
	- For public vars make them private and always write the get and set
	- For readonly var add the prefix like this r_readOnlyVar
	- As the setter can have more code inside if possible it should always be used
	- Prefer public properties/methods for the external API of a class. Use PascalCase for class names and camelCase for their members.
	- Mark implementation details as `private` or `protected` to clearly separate API vs internals.
	- Use `readonly` for fields that shouldn't change after construction.

- Types and interfaces
	- Prefer explicit types for exported functions and public-facing symbols. Let local variables use type inference when obvious.
	- Use interfaces or type aliases for structured data (e.g. `interface Player { id: string; health: number }`).
	- Never use `any`. Instead concat more than one type (e.g. `string | number`)

- Functions and methods
	- Small, single-responsibility functions are easier to test and reason about.
  - Always write the return type to avoid misunderstandings.
	- Return `void` explicitly for functions that have side effects only.
	- Prefer named parameters in objects for functions that take multiple optional arguments.

- Files and modules
	- Keep one exported class or logical module per file when practical. Name the file after the class/module (e.g. `ShopUI.ts`).
	- Use relative imports within the project (e.g. `./ui/GameUI`) and keep import paths consistent.

- Safety and runtime checks
	- Validate external inputs early (network payloads, user input) and use TypeScript types to narrow possible shapes.
	- Use non-null assertions sparingly. Prefer explicit checks and early returns.

- Readability and tooling
	- Use ESLint and Prettier rules consistently; run `npm run check` before commits.
	- Add concise JSDoc comments to public APIs to improve editor hints and generated docs.

- Performance & memory
	- Prefer reusing objects (object pools) for hot paths such as rendering or physics loops.
	- Keep allocations during frame updates minimal; preallocate arrays when possible.

These guidelines are intentionally pragmatic — adapt them for your team's needs, but keep consistency across the codebase.

## Project folder schema (detailed)

Root
├─ assets/                 # Images, gifs and other static assets
├─ src/
│  ├─ client/              # Client-side app (Three.js + UI)
│  │  ├─ game/
│  │  │  ├─ engine/        # Core engine code: GameEngine.ts, Collider.ts
│  │  │  ├─ instances/     # Scene instances: ArenaInstance, PlayerInstance, ShopInstance, ZombieInstance
	│  │  │  ├─ ArenaInstance.ts
	│  │  │  ├─ PlayerInstance.ts
	│  │  │  ├─ ShopInstance.ts
	│  │  │  └─ ZombieInstance.ts
	│  │  ├─ ui/            # UI components: GameUI, ShopUI, ZombieUI
	│  │  │  ├─ GameUI.ts
	│  │  │  └─ ShopUI.ts
	│  │  ├─ PlayerController.ts
	│  │  └─ Weapons.ts
	│  ├─ index.html
	│  ├─ index.css
	│  └─ main.ts           # bootstraps scene, GameEngine, PlayerController, UI
	│
	│  (public/ contains static images used by the client)
	│
	├─ server/               # Server-side code and express endpoints
	│  ├─ core/              # Core server logic (API handlers, game state sync)
	│  └─ index.ts           # server entry
	│
	└─ shared/               # Types and utilities shared by client & server
		 ├─ types/
		 │  ├─ api.ts
		 │  └─ game.ts         # shared game types and interfaces
		 └─ debug.ts
├─ tools/                  # Helper scripts and build/tooling configs
├─ devvit.json             # Devvit app manifest
├─ package.json            # NPM scripts and dependencies
├─ tsconfig.json           # TypeScript config
└─ README.md               # This file

Notes:
- Keep UI code under `src/client/game/ui` and scene logic under `src/client/game/instances` to separate concerns.
- `ShopUI` is a small, focused UI component owned by `GameUI` (the main UI entry). Use `GameUI` as the single place to update HUD and player state.
- Shared types live in `src/shared/types` so both client and server can import a single source of truth for interfaces.

## Roadmap

A prioritized plan of work to take the project from prototype → playable → polished. Each item lists recommended subtasks and clear acceptance criteria.

1) Start / Main Menu (High priority)
	 - Deliverables: `StartMenu` UI with Start, Options, and Credits; keyboard/gamepad navigation
	 - Subtasks:
		 - Design modal/overlay layout and keyboard focus rules
		 - Implement a DOM-based StartMenu that emits `startGame` and `openOptions` events
		 - Wire `startGame` to the existing bootstrap flow so the engine begins when pressed
	 - Acceptance: players can start a game from the menu and open options; menu visible on first load.

2) Audio & Music (High priority)
	 - Deliverables: global AudioManager and `AudioControls` UI (master/music/sfx volume and mute)
	 - Subtasks:
		 - Implement a small AudioManager abstraction for music and SFX
		 - Add `AudioControls` UI with sliders and mute toggles; persist settings to localStorage
		 - Play lobby music and crossfade to gameplay music on start
	 - Acceptance: audio settings persist and take effect immediately; music plays in lobby and switches on start.

3) Shop & Economy (Medium priority)
	 - Deliverables: server-validated purchases, item catalog and improved Shop UI
	 - Subtasks:
		 - Model the item catalog and expose it via an API or local manifest
		 - Validate purchases server-side (simple endpoint) and sync player currency
		 - Add purchase confirmation flow and error handling in the Shop UI
	 - Acceptance: purchases are validated and reflected in the player state; UI communicates success/errors.

4) Visual Effects & Performance (Medium priority)
	 - Deliverables: particle system with pooling and `EffectsUI` quality controls
	 - Subtasks:
		 - Implement a pooled particle spawner and basic FX (bullet impacts, blood, smoke)
		 - Add `EffectsUI` slider/toggle to control intensity and quality presets
		 - Profile and provide low/medium/high presets for performance-sensitive devices
	 - Acceptance: effects are toggleable and have configurable quality presets.

5) Server & Multiplayer Baseline (Longer-term)
	 - Deliverables: server skeleton, state synchronization plan, `ServerPanel` test UI
	 - Subtasks:
		 - Define simple server API routes (join, fetch state, submit purchase)
		 - Implement an express-based server skeleton that returns initial game state
		 - Add `ServerPanel` UI to connect, show latency and run test actions
	 - Acceptance: client can connect and fetch state; server authoritatively validates purchases.

6) Polish & Release (Final)
	 - Deliverables: CI checks, eslint/prettier rules, basic automated tests and release notes
	 - Subtasks:
		 - Add linting and formatting CI steps and pre-commit hooks
		 - Add minimal unit tests and a smoke test for the server endpoints
		 - Prepare a release build and a short changelog
	 - Acceptance: passing CI, documented release procedure and basic tests in place.

Notes
- Prioritize Start UI and Audio early — they improve perceived quality rapidly.
- Server work should be started early if you plan to persist progression or support multiplayer.
- Performance-sensitive features should have quality knobs so lower-end devices can still run smoothly.

Want it split into issues or checklists? I can convert each roadmap item into GitHub issues or a series of PR checklists next.
