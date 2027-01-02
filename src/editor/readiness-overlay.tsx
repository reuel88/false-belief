import { isometricTransform } from '../rendering/isometric-projection.ts';
import { tile } from '../rendering/board-geometry.ts';

export function ReadinessOverlay({ cells, width, height, isometric }: { cells: number[]; width: number; height: number; isometric: boolean }) {
  return <g aria-label="Disconnected floor areas" pointerEvents="none" transform={isometric ? isometricTransform(height) : undefined}>
    {cells.map(cell => <rect key={cell} x={(cell % width) * tile + 2} y={Math.floor(cell / width) * tile + 2} width={tile - 4} height={tile - 4} fill="#ffb454" fillOpacity=".22" stroke="#ffb454" strokeWidth="1.5" strokeDasharray="4 3"/>)}
  </g>;
}
