import { useLayoutEffect, useRef } from 'react';
import type { Vector } from '../game/world/grid.ts';
import { cameraViewBox, clampZoom, followCamera } from './follow-camera.ts';
import type { CameraBounds, CameraFrame } from './follow-camera.ts';

export function useFollowCamera({ bounds, target, zoom, locked, resetKey, onZoomChange }: {
  bounds: CameraBounds; target: Vector; zoom: number; locked: boolean; resetKey: unknown;
  onZoomChange?: (zoom: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const latest = useRef({ bounds, target, zoom, locked, onZoomChange });
  const frame = useRef<CameraFrame | undefined>(undefined);
  useLayoutEffect(() => { latest.current = { bounds, target, zoom, locked, onZoomChange }; });
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) return;
    const options = latest.current;
    frame.current = followCamera(options.bounds, options.target, options.zoom);
    element.setAttribute('viewBox', cameraViewBox(frame.current));
    if (!options.onZoomChange && options.zoom === 1) return;
    let animation = 0, last = performance.now();
    function animate(now: number) {
      const o = latest.current;
      const next = followCamera(o.bounds, o.target, o.zoom, frame.current, (now - last) / 1000, o.locked);
      last = now;
      if (!frame.current || Math.abs(next.x-frame.current.x)>.001 || Math.abs(next.y-frame.current.y)>.001 || next.width!==frame.current.width || next.height!==frame.current.height) {
        frame.current = next;
        element!.setAttribute('viewBox', cameraViewBox(next));
      }
      animation = requestAnimationFrame(animate);
    }
    function wheel(event: WheelEvent) {
      const o = latest.current;
      // Leave browser zoom shortcuts and horizontal page gestures alone.
      if (!o.onZoomChange || event.ctrlKey || event.metaKey || !event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
      event.preventDefault();
      if (o.locked) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element!.clientHeight : 1);
      o.onZoomChange(Math.round(clampZoom(o.zoom - Math.sign(delta) * Math.min(.15, Math.abs(delta) * .002)) * 100) / 100);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    animation = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(animation); element.removeEventListener('wheel', wheel); };
  }, [bounds.width, bounds.height, resetKey]);
  return svg;
}
