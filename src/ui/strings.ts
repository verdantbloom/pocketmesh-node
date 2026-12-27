/** Every text of the interface that is not a command label, in one place. */
export const S = {
  untitled: 'Untitled',
  notSaved: 'Not saved',
  perspective: 'Perspective',
  help: 'Help',
  about: 'About',
  feedback: 'Feedback',
  close: 'Close',
  objectMode: 'Object Mode',
  editMode: 'Edit Mode',
  objects: 'Objects',
  vertices: 'Vertices',
  edges: 'Edges',
  faces: 'Faces',
  objectHint: 'Tab: edit the object. G: move it. Middle button: turn the view.',
  editHint:
    'Click: select, with Shift: add. 1, 2, 3: vertex, edge, face. G: grab. E: extrude faces. Tab: done.',
  noWebgl: 'This browser does not offer WebGL2, which the 3D view needs.',
  aboutText: 'A small polygon modeler that runs in the browser. Files stay on this computer.',
  aboutThirdParty: 'Licences, including those of the libraries used',
  helpRows: [
    ['Turn the view', 'Middle button and drag, or Alt with the left button. Touch: one finger'],
    ['Move the view', 'Shift with the middle button. Touch: two fingers'],
    ['Zoom', 'Mouse wheel. Touch: pinch'],
    ['Select', 'Click. With Shift, add or remove. Click empty space to select nothing'],
    [
      'While moving',
      'X, Y, Z: lock to an axis, again to free it. Click or Enter: confirm. Right-click or Esc: cancel',
    ],
    ['Leave the 3D view with the keyboard', 'Shift Tab'],
  ],
} as const;
