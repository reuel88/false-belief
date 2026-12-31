import type { Interaction } from '../../game/world/environment.ts';

/** Keep a still-usable target unless another is meaningfully closer. */
export function interactionTarget(choices: readonly Interaction[], previousId: string | null): Interaction | undefined {
  const nearest = [...choices].sort((a,b)=>a.distance-b.distance || a.id.localeCompare(b.id))[0];
  const previous = choices.find(choice=>choice.id===previousId);
  return previous && nearest && previous.distance <= nearest.distance + .2 ? previous : nearest;
}
