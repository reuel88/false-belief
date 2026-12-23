# TODO

## Make sneaking and distractions meaningful

Player feedback: it currently feels possible to play without using sneaking or distractions, so these abilities are not earning their place in the gameplay loop.

- [ ] Playtest why normal walking is sufficient: examine patrol timing, hearing range, pursuit pressure, and available routes.
- [x] Improve the trade-off between walking and sneaking. Silence should offer a clear advantage in risky areas that justifies slower movement.
- [ ] Improve distraction usefulness. A well-placed throw should create a readable opportunity to cross a guarded route, reach the objective, or escape a search.
- [x] Make ability feedback clearer: show when the player is sneaking, where a throw can land, and when the guard hears and investigates a sound.
- [ ] Tune the level to introduce safe opportunities to learn each ability, followed by situations where combining them is rewarding. Preserve multiple viable approaches rather than forcing scripted ability use.
- [ ] Compare walk-only, sneak-heavy, and distraction-assisted playthroughs. Verify that deliberate ability use improves the player's options and success rate.

Success criterion: players can explain when and why they chose to sneak or throw a distraction, and can recognize the advantage it created. Distractions must continue to influence the guard through evidence and beliefs rather than directly commanding its destination.

## Guard panic after discovering the stolen data

- [x] Let the guard discover that the data is missing through a legitimate observation, such as inspecting the objective location.
- [x] Trigger a visibly panicked, frantic search when the guard realizes the data has been taken, with increased urgency and clear feedback to the player.
- [ ] Tune the escalation to make extraction more tense while keeping sneaking, distractions, and escape routes useful.
- [x] Keep the search driven by evidence and location beliefs. Discovering the theft must not reveal the player's current position or trigger an instant alert before the guard notices it.

Implemented in v0.2: stronger footstep hearing, separate suspicion, valid-throw feedback, objective-room patrol, and persistent theft-triggered panic. Broader ability balancing and human playtesting remain open.
