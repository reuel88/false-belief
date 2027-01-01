# Guard logic

`GuardAgent` coordinates a guard. XState still owns the broad modes. Behaviours choose intentions; actions execute them. Perception is the only source of player information.

## Update flow

1. The simulation samples every guard's observation before any guard moves.
2. `guard-memory.ts` combines local evidence and delivered radio reports. It updates beliefs, suspicion, remembered places and communication state.
3. `behaviours/investigate-behaviour.ts` advances the active investigation phase. The controller evaluates the broad mode using those completion signals.
4. `behaviours/plan-behaviour.ts` selects the mode's base intention. Maintenance, door handling, visual acquisition and radio holding can propose a more urgent action.
5. `actions/action-intent.ts` selects one intention. Only its world effects are applied. `actions/move-action.ts` executes movement or inspection.
6. `guard-snapshot.ts` builds a copied read model for the UI, recorder and replay tools. Presentation does not control AI decisions.

## Ownership

| Module | Owns |
| --- | --- |
| `guard-memory.ts` | Beliefs, suspicion, observed doors, cleared spots, evidence history and received claims |
| `guard-machine.ts` | Patrol / investigate / suspicious / search / chase / panic transitions |
| `behaviours/investigate-behaviour.ts` | Trail, glimpse destination and explicit investigation phase |
| `behaviours/patrol-behaviour.ts` | Patrol waypoint and stop policy |
| `behaviours/search-behaviour.ts`, `room-search.ts` | Room selection, coverage and room inspection |
| `behaviours/chase-behaviour.ts` | Pursuit intention from confirmed visual contact |
| `behaviours/watch-exit-behaviour.ts` | Direction and label for an exit watch or destination check |
| `behaviours/maintenance-behaviour.ts` | Repair queue, inspection progress and replacement history |
| `coordination/` | Delayed radio transport and search assignments |
| `actions/door-action.ts` | Door opening, crossing, closing and doorway checks |
| `actions/inspect-action.ts` | Turning and time spent looking in each direction |
| `actions/move-action.ts` | Position, facing and grid/continuous movement execution |
| `guard-policy.ts` | Optional providers and shared timing policy |

The old `radio.ts` and `look-around.ts` paths are compatibility exports. Use the files under `coordination/` and `actions/` for new code.

## Investigation phases

`approach-clue → inspect-clue → face-route → follow-route → check-destination → complete`

`idle` means no active trail. A fresh clue cancels the old trail; direct sight can immediately interrupt it. The origin stays fixed while the destination changes. Intermediate footprint tiles do not cause inspection pauses. A hold action stops motion without replacing the planned destination.

## Adding a behaviour

- Put its state and cancellation methods in a kebab-case file under `behaviours/`.
- Read observations, remembered knowledge and permitted world geometry. Never read the hidden player's position.
- Return an `ActionIntent`. Use `kind: 'move'`, `'inspect'` or `'hold'`; include the explanation in `activity`.
- Request world changes through `effects`, rather than calling environment mutations while evaluating candidates.
- Register the proposal in the coordinator. Add a source to the explicit priority table only when a new arbitration category is necessary.
- Decide what interrupts, suspends and resets the work. Add tests for those transitions, not just the happy path.

The current precedence is radio hold, door handling, visual acquisition, maintenance, then the base behaviour. Door actions are eligible only when the higher-level action permits movement. Radio transmission itself is a separate concern: confirmed free-movement pursuit does not propose a radio hold and can continue while transmitting.

Providers are stateful: only call their planning methods when their eligibility conditions hold. Cancelling an inspection resets its timer; it must not silently erase remembered evidence. World-effect callbacks remain deferred by the simulation until every guard has acted.

## Disabling or removing optional logic

`guard.configureBehaviours({ maintenance: false })` removes maintenance proposals and clears pending repair work. `investigationTrails: false` cancels active trails; guards still investigate evidence using the broad state machine. `coordination: false` clears/ignores search claims while preserving radio evidence reports.

These switches are code-level controls, not new sidebar settings. Defaults preserve the current game. When deleting a provider, remove its registration, state and tests together; other providers must not depend on its private fields.

## Reset and replay rules

- New evidence reopens nearby cleared places, not every place on the map.
- Confirmed sight cancels investigations and door work that would delay pursuit.
- Editing position, facing or patrol cancels transient work and invalidates spatial memory, but preserves confirmed-intruder knowledge.
- Relocating fixtures refreshes the guard's geometry references and clears obsolete repair work.
- Restart constructs new guards. No module-level mutable AI state is shared between them.

## Verification

Run `bun run build` and `bun run test`. Focused contracts live in `tests/core/guard-actions.test.ts` and `tests/integration/guard-lifecycle.test.ts`. Existing investigation, radio, door, movement and replay tests protect gameplay while modules are changed.

Use the existing seeded simulation to reproduce failures. Browser playtests should then check visual explanations, movement through doors and interrupted actions; they complement the deterministic tests.
