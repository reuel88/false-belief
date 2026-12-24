import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
function files(directory:string):string[] {
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(directory,entry.name)):[join(directory,entry.name)]);
}
function dependencies(file:string):string[] {
  return [...readFileSync(file,'utf8').matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)].map(match=>match[1]);
}

test('simulation, replay and scenarios remain independent of React and UI features',()=>{
  for(const area of ['game','replay','scenarios'])for(const file of files(join(root,'src',area))){
    assert.ok(!file.endsWith('.tsx'),`${relative(root,file)} must remain headless`);
    for(const dependency of dependencies(file)){
      assert.ok(!/^react(?:-dom)?(?:\/|$)/.test(dependency),`${relative(root,file)} imports React`);
      if(!dependency.startsWith('.'))continue;
      const target=relative(join(root,'src'),resolve(dirname(file),dependency)).split('/')[0];
      assert.ok(!['app','editor','gameplay','rendering','campaign'].includes(target),`${relative(root,file)} depends on UI feature ${target}`);
      if(area==='game')assert.equal(target,'game',`${relative(root,file)} depends on an outer feature`);
    }
  }
});

test('the shared renderer does not depend on a screen, replay engine or authored scenarios',()=>{
  for(const file of files(join(root,'src/rendering')))for(const dependency of dependencies(file)){
    if(!dependency.startsWith('.'))continue;
    const target=relative(join(root,'src'),resolve(dirname(file),dependency)).split('/')[0];
    assert.ok(['rendering','game'].includes(target),`${relative(root,file)} depends on ${target}`);
  }
});

test('source and test filenames use kebab-case',()=>{
  for(const file of [...files(join(root,'src')),...files(join(root,'tests'))]){
    assert.match(basename(file),/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+)+$/,relative(root,file));
  }
});
