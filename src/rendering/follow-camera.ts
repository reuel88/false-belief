import type { Vector } from '../game/world/grid.ts';

export type CameraBounds = { width: number; height: number };
export type CameraFrame = CameraBounds & { x: number; y: number };
export const DEFAULT_CAMERA_ZOOM = 1.75;
export function clampZoom(zoom: number): number {
  return Number.isFinite(zoom) ? Math.max(1, Math.min(3, zoom)) : DEFAULT_CAMERA_ZOOM;
}
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

/** The camera only changes presentation; all targets and collisions remain in world space. */
export function followCamera(bounds: CameraBounds, target: Vector, zoom: number, previous?: CameraFrame, seconds = 0, locked = false): CameraFrame {
  if (locked && previous) return previous;
  const width = bounds.width / clampZoom(zoom), height = bounds.height / clampZoom(zoom);
  const changedSize = !previous || previous.width !== width || previous.height !== height;
  if (changedSize) return { x: clamp(target.x - width / 2, bounds.width - width), y: clamp(target.y - height / 2, bounds.height - height), width, height };
  // A central movement buffer avoids reacting to every footstep. Beyond it, ease toward the edge of the buffer.
  const adjust = (origin: number, size: number, point: number, bound: number) => {
    const offset = point - (origin + size / 2), buffer = size * .12;
    const desired = clamp(origin + Math.sign(offset) * Math.max(0, Math.abs(offset) - buffer), bound - size);
    const blend = 1 - Math.exp(-8 * Math.min(.05, Math.max(0, seconds)));
    return clamp(origin + (desired - origin) * blend, bound - size);
  };
  return { x: adjust(previous.x, width, target.x, bounds.width), y: adjust(previous.y, height, target.y, bounds.height), width, height };
}
export function cameraViewBox(frame: CameraFrame): string {
  return `${frame.x} ${frame.y} ${frame.width} ${frame.height}`;
}
