import { useEffect, useState } from 'react';

export function SpeedControl({label,value,min,max,step,unit,onChange}: {
  label:string;value:number;min:number;max:number;step:number;unit:string;onChange:(value:number)=>void;
}) {
  const [draft,setDraft]=useState(String(Number(value.toFixed(2))));
  useEffect(()=>setDraft(String(Number(value.toFixed(2)))),[value]);
  function commit() {
    const number=Number(draft);
    if(draft.trim()&&Number.isFinite(number)){
      const next=Math.min(max,Math.max(min,number));
      setDraft(String(Number(next.toFixed(2))));onChange(next);
    }
    else setDraft(String(Number(value.toFixed(2))));
  }
  return <div className="speed-control">
    <label className="sound-range"><span>{label} · {unit}</span><input aria-label={label} type="range" min={min} max={max} step="any" value={value} onChange={event=>onChange(Number(Number(event.target.value).toFixed(2)))} onKeyDown={event=>{
      const direction=['ArrowRight','ArrowUp'].includes(event.key)?1:['ArrowLeft','ArrowDown'].includes(event.key)?-1:0;
      if(direction){event.preventDefault();onChange(Math.min(max,Math.max(min,Number((value+direction*step).toFixed(2)))));}
    }}/></label>
    <input aria-label={`${label} value`} className="speed-value" type="number" min={min} max={max} step={step} value={draft} onChange={event=>setDraft(event.target.value)} onBlur={commit} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/>
  </div>;
}
