import { useState } from 'react';
import { MISSIONS } from './missions.ts';
import type { Mission } from './missions.ts';
import { isUnlocked } from './progress.ts';
import type { CampaignProgress } from './progress.ts';

function MapPreview({mission}:{mission:Mission}) {
  const s=mission.scenario,width=s.rows[0].length,height=s.rows.length;
  const point=(cell:number)=>({x:cell%width+.5,y:Math.floor(cell/width)+.5});
  const player=point(s.spawn),goal=point(s.objective);
  return <svg className="mission-map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${mission.title} map preview: ${s.guards.length} ${s.guards.length===1?'guard':'guards'}`}>
    <rect width={width} height={height} fill="#172126"/>
    {s.rows.flatMap((row,y)=>[...row].flatMap((c,x)=>c==='#'?[<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#35454b"/>]:[]))}
    {s.boundaries?.map(e=><line key={e.id} x1={e.x} y1={e.y} x2={e.x+(e.axis==='y'?1:0)} y2={e.y+(e.axis==='x'?1:0)} stroke={e.kind==='door'?'#d5b58b':'#8b9a9c'} strokeWidth=".13"/>)}
    {s.fixtures.filter(f=>f.kind!=='door'||!f.edgeId).map(f=>{const p=point(f.cell);return <rect key={f.id} x={p.x-.3} y={p.y-.3} width=".6" height=".6" fill={f.kind==='light'?'#f9d48c':'#b28a61'}/>;})}
    <circle cx={player.x} cy={player.y} r=".35" fill="#52e0aa"/>
    <rect x={goal.x-.3} y={goal.y-.3} width=".6" height=".6" fill="#79b9f7"/>
    {s.guards.map(g=>{const p=point(g.spawn);return <circle key={g.id} cx={p.x} cy={p.y} r=".35" fill="#ed7977"/>;})}
  </svg>;
}
export function MissionSelect({progress,onLaunch,onSandbox,storageWarning}:{progress:CampaignProgress;onLaunch:(mission:Mission)=>void;onSandbox:()=>void;storageWarning:string}) {
  const next=MISSIONS.findIndex(m=>!progress.completed[m.id]);
  const [selected,setSelected]=useState(next<0?MISSIONS.length-1:next);
  const mission=MISSIONS[selected],completion=progress.completed[mission.id],unlocked=isUnlocked(progress,selected);
  const completed=MISSIONS.filter(m=>progress.completed[m.id]).length;
  return <main className="campaign-shell">
    <header className="campaign-hero"><span className="eyebrow">FALSE BELIEF · A STEALTH PUZZLE CAMPAIGN</span><h1>Leave them<br/><em>the wrong story.</em></h1><p>Watch the patrols. Shape the evidence. Take the data and get out.</p><div className="campaign-progress"><span>{completed} / {MISSIONS.length} missions complete</span><progress value={completed} max={MISSIONS.length} aria-label="Campaign completion"/>{completed===MISSIONS.length&&<strong>Campaign complete — revisit a mission for its optional challenge.</strong>}</div></header>
    {storageWarning&&<p role="status" className="lab-error">{storageWarning}</p>}
    <section className="mission-cards" aria-label="Campaign missions">{MISSIONS.map((m,i)=>{const done=progress.completed[m.id],open=isUnlocked(progress,i);return <button className={`mission-card${selected===i?' selected':''}`} key={m.id} aria-pressed={selected===i} onClick={()=>setSelected(i)}><MapPreview mission={m}/><span className="mission-number">MISSION {String(i+1).padStart(2,'0')} · {done?'COMPLETE':open?'AVAILABLE':'LOCKED'}</span><strong>{m.title}</strong><span>{m.subtitle}</span>{done&&<small>Best: {done.bestTicks} ticks{done.challenge?' · Challenge earned':''}</small>}</button>;})}</section>
    <section className="mission-briefing" aria-labelledby="briefing-title"><div><span className="eyebrow">MISSION {String(selected+1).padStart(2,'0')} · {mission.focus}</span><h2 id="briefing-title">{mission.title}</h2><p>{mission.briefing}</p><p><strong>Objective:</strong> take the blue data, then return to your green extraction tile.</p><p><strong>Optional challenge:</strong> {mission.challengeLabel}.{completion?.challenge?' Earned.':''}</p><details><summary>Need a starting idea?</summary><p>{mission.hint}</p></details></div><div className="briefing-actions"><button className="primary" disabled={!unlocked} onClick={()=>onLaunch(mission)}>{unlocked?(completion?'Replay mission':'Start mission'):`Complete ${MISSIONS[selected-1]?.title} first`}</button><p>{mission.scenario.guards.length} {mission.scenario.guards.length===1?'guard':'guards'} · {mission.scenario.rows[0].length} × {mission.scenario.rows.length} tiles</p><p>Use any route or tactic. The optional challenge is never required to unlock the next mission.</p></div></section>
    <section className="campaign-controls" aria-label="How to play"><h2>Your tools</h2><div><p><kbd>W A S D</kbd> or arrows<br/>Move freely; combine directions to move diagonally.</p><p><kbd>Shift</kbd><br/>Toggle sneaking. You can choose hold mode in the sidebar.</p><p><kbd>Q</kbd> then click<br/>Pause time to aim a distraction. Optional slow motion is in the sidebar.</p><p><kbd>E</kbd><br/>Use a nearby light, case, or door.</p><p><kbd>P</kbd> / <kbd>N</kbd><br/>Pause or advance one frame to plan a crossing.</p></div><p>Your campaign progress is saved on this browser. Mission results use your chosen gameplay settings. Experiment controls, the editor, and replay lab remain available.</p><button onClick={onSandbox}>Open original sandbox</button></section>
  </main>;
}
