import type { PlayReadiness, ReadinessTool } from './play-readiness.ts';

export function PlayReadinessPanel({ readiness, validation, showDisconnected, onShowDisconnected, onChoose }: {
  readiness: PlayReadiness; validation: string; showDisconnected: boolean;
  onShowDisconnected: (show: boolean) => void; onChoose: (tool: ReadinessTool) => void;
}) {
  const complete = readiness.checks.filter(check => check.complete).length;
  return <section className="play-readiness" aria-label="Ready to play checklist">
    <h2>Ready to play</h2>
    <p role="status">{validation ? `${complete} of ${readiness.checks.length} basics ready` : '✓ Your level is ready to test'}</p>
    <ul>{readiness.checks.map(check => <li key={check.id}>
      <span>{check.complete ? '✓' : '○'} {check.label}</span>
      {!check.complete && <><p>{check.hint}</p><button onClick={() => onChoose(check.tool)}>{check.tool === 'edge-door' ? 'Add a door' : check.label}</button></>}
    </li>)}</ul>
    {readiness.disconnectedCells.length > 0 && <label className="toggle"><input type="checkbox" checked={showDisconnected} onChange={e => onShowDisconnected(e.target.checked)}/>Highlight disconnected floor ({readiness.disconnectedCells.length} tiles)</label>}
    {readiness.disconnectedCells.length > 0 && showDisconnected && <p>Orange tiles cannot reach the player start, or the largest floor area if no start is placed.</p>}
    {validation && <p className="lab-error">Next validation issue: {validation}</p>}
    <p>Play level checks objects, routes and level settings too. People and lights are optional.</p>
  </section>;
}
