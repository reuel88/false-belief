export type EditorMode='layout'|'objects'|'actors'|'test';
export const EDITOR_MODES:readonly {id:EditorMode;label:string;hint:string}[]=[
  {id:'layout',label:'Layout',hint:'Shift-click walls and doors to select a group. Drag to move; Delete removes the selection.'},
  {id:'objects',label:'Objects',hint:'Choose an object, then click or drag it onto the map.'},
  {id:'actors',label:'Actors',hint:'Add people and configure their routines, responses, and appearance.'},
  {id:'test',label:'Test',hint:'Play, pause and scrub. Edits at a replay moment create a new take.'},
];
