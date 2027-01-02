# People

The editor authors `PersonDefinition`: identity, appearance, routine, and behaviour
configuration. A uniform does not grant pursuit. Residents can pursue; uniformed
people can report or retreat. There is no occupation-based decision in this model.

`PersonSystem` owns the live roster and communication network. The established
security and routine controllers are compatibility behaviour adapters under
`ai/` and `civilians/`; their old array-shaped views remain for rendering, debugging,
and older replay edits. They are not additional people. Do not add a third entity
array for a new occupation. New authored configuration belongs in `people/`.

## Runtime and extension points

- `person-definition.ts` translates configuration to the existing behaviour
  adapters. Pursuit enables the tested investigation/search/chase engine. Timed
  activities compile to its interruptible patrol scheduler. Non-pursuing people
  use the routine/report/retreat adapter, with optional disturbance investigation.
- `behaviours/reaction-sequence.ts` owns the progress of data-only danger
  responses. Actions execute in order in simulation time. `expression: 'cry'` on
  retreat allows crying while moving. A blocking cry/freeze step holds movement.
- `behaviours/yell-behaviour.ts` originates warnings only from local observations.
  Reports contain the witnessed position, never the current hidden player position.
- `communication/communication-network.ts` routes audible warnings, deduplicates
  delivery, and schedules audible acknowledgements. A long-range yell does not
  guarantee the caller can hear a shorter reply. Received warnings never trigger
  an automatic rebroadcast. An unacknowledged caller continues seeking help.
- `behaviours/room-lighting-behaviour.ts` proposes physical switch tasks. World
  occupancy/policy lives in `Environment`, which rechecks occupancy before
  committing an off operation. Pursuit, fear reactions, and urgent reporting
  preempt lighting work. Routine switch-offs do not create sabotage evidence.

To add a behaviour, define its typed, serializable configuration and validation,
put its progress/cancellation logic in a kebab-case module, and connect its
proposal at the appropriate adapter boundary. Use existing movement and door
execution. Keep sensing separate from decisions, and commit world changes after
observations. Add a focused test for interruption and deterministic replay, plus
an editor control when authors need to configure it. Do not embed executable
JavaScript in saves or give modules access to hidden player coordinates.

This is a typed behaviour system, not a general visual scripting engine. Dedicated
crying, eating, and TV animations/audio are presentation work; currently activities
and expressions have labels and existing character sprites.

## Authoring

Actors mode has one People inspector: add/remove people, apply presets, change
appearance, configure pursuit/reporting/yelling, and author activity stops.
The advanced patrol controls retain existing directional/pause authoring.
A level may have no pursuing people, or no people at all. Removing someone clears
report-recipient references to them. Changes in replay create explicit edits;
switching response adapters preserves confirmed intruder knowledge.

Room-lighting policies use existing authored search-area boundaries. Configure
those policies in the base layout (not mid-replay). Switches should be inside
the room they control. `occupied` lights are turned off by the last departing
person and on by the next user. `always-on` rooms are restored when used.
Unconfigured rooms preserve legacy light-restoration behaviour.

`mansionExample()` is available under Start a different draft. It provides a
husband working/snacking with pursuit, and a wife watching TV/getting drinks who
yells to him before seeking him in person. It is a test scene, not a campaign mission.

## Formats and compatibility

Public level exports use schema 3 with one `people` list. The importer accepts
schemas 1/2 and 3 and normalizes to the internal compatibility views. Original
patrol style/timing is retained rather than silently replacing it with activity
waits. Public recordings export person-based initial scenarios and entity-edit
rosters. Old recording inputs and partial edits stay supported; replay reconstructs
behaviour state deterministically from initial configuration and inputs.

Do not maintain independent editable copies of `people` and legacy arrays.
`peopleFromLevel` reads the current adapters; `compilePeople` creates them from
one authoring change. Snapshot `people` is a read model, reusing already-built
actor snapshots rather than recomputing perception or inference.
