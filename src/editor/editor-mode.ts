export type EditorMode='layout'|'objects'|'actors'|'test';
export const EDITOR_MODES:readonly {id:EditorMode;label:string;hint:string}[]=[
  {id:'layout',label:'Layout',hint:'Click a room floor to move its contents or resize its walls. Shift-click individual walls and doors to select a group.'},
  {id:'objects',label:'Objects',hint:'Choose an object, then click or drag it onto the map.'},
  {id:'actors',label:'Actors',hint:'Add people and configure their routines, responses, and appearance.'},
  {id:'test',label:'Test',hint:'Play, pause and scrub. Edits at a replay moment create a new take.'},
];
