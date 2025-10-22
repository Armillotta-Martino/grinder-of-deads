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

## Features

A list of feature to implement in the game
## Features & Game TODO

This section is a prioritized TODO checklist for building the game. Use it as a single place to track features, art/audio assets, systems, and release tasks. Each item is actionable and (where helpful) references the implementation area in the repo.

Core gameplay
- [ ] Player movement polish (camera smoothing, input remapping)
- [ ] Player progression / XP / leveling
- [ ] Combat: hit detection, damage feedback, stagger/knockback
- [ ] Enemy AI improvements (pathfinding, state machines, special behaviors)
- [ ] Waves, spawn balancing, and difficulty scaling
- [ ] Power-ups and temporary modifiers (speed, damage, shields)

Systems
- [x] Model loader utility (uniform API + async) — `src/client/game/loaders/ModelLoader.ts`
- [x] Collider manager and basic trigger handling — `src/client/game/engine/Collider.ts`
- [x] Shop instance + UI (in-arena shop popup) — `src/client/game/instances/ShopInstance.ts`, `src/client/game/ui/ShopUI.ts`
- [ ] Inventory & equipment system (persistence & sync with server)
- [ ] Item / weapon data schema (JSON + server endpoints)
- [ ] Save/load / persistent state (if needed)

Rendering & UX
- [x] Basic HUD and in-arena UI (`src/client/game/ui/GameUI.ts`)
- [x] Zombie health bar UI (`src/client/game/ui/ZombieUI.ts`) — positioned and scale-compensated
- [ ] Main menu, pause, and settings screens
- [ ] Visual feedback (hit flashes, damage numbers, popups)
- [ ] Post-processing / simple effects (bloom, vignette, tone mapping)

3D Assets & Art pipeline
- [x] Small test zombie GLB integrated (`src/client/public/models/test/zombie.glb`)
- [ ] Final player model (rigged)
- [ ] Final zombie model(s) (rigged + animations)
- [ ] Arena / level geometry and props
- [ ] Shop model (kiosk) and shop props
- [ ] Weapon models and pick-ups
- [ ] Bullet / projectile VFX and simple trails
- [ ] Establish asset naming and publishing pipeline (where to store large assets / CDN)

Audio
- [ ] Design audio architecture (Music manager + SFX manager)
- [ ] Collect / license background music
- [ ] Implement SFX for player, weapons, zombies, shop interactions
- [ ] Add audio mixing / volume controls in settings

Networking & Server
- [ ] Server-side authoritative game loop (if multiplayer) — `src/server/*`
- [ ] Player join / leave, matchmaking or room management
- [ ] Server APIs for shop purchases and persistent player data
- [ ] Anti-cheat and validation for critical actions (purchases, damage)

Quality, testing & release
- [ ] Automated tests for core systems (unit + small integration tests)
- [ ] Playtesting checklists and bug triage process
- [ ] Build pipeline: ensure `dist/client` contains only deployable assets (remove large dev artifacts before upload)
- [ ] Release checklist and small deployment runbook (how to publish to Devvit)

Tools & developer ergonomics
- [ ] Editor setup guide (VSCode settings, recommended extensions)
- [ ] Linting / formatting rules and pre-commit hooks
- [ ] Asset import utilities and small editor scripts for common tasks

Priorities / Suggested milestones
1. Solid core loop: player movement, basic AI, damage, and HUD
2. Shop + economy + weapons (playable loop)
3. Art pass: player, zombie, arena
4. Polish: audio, VFX, UI/UX
5. Multiplayer and persistence (optional)

How to contribute
- Create a small, focused branch for the feature (e.g., `feature/shop-sfx`) and open a PR against `dev`.
- Add tests for behavior when possible and update README or code comments describing new config keys or public APIs.

If you'd like, I can convert this README TODO into individual issues or a project board with prioritized tickets.




CUSTOM TODO (MVP TODO)

- Create 3d models
- Add 3d models
- Add textures
- Add 3d animations
- Add sounds
- Make the UI better
- Add music
