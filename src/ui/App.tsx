import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { openFeedback } from '../app/feedback.ts';
import { changed, doc, edit, notice, selectedObjects, selection, selectMode, tool } from '../app/store.ts';
import { COMMANDS, type CommandId, type Context, isEnabled, run } from '../input/commands.ts';
import { S } from './strings.ts';

const dialog = signal<'none' | 'help' | 'about'>('none');
const perspective = signal(false);

/** Keeps the keyboard with the 3D view when a button is clicked with the mouse. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

function Button(props: { id: CommandId; context: Context; pressed?: boolean }) {
  const { id, context, pressed } = props;
  const { label, keys } = COMMANDS[id];
  return (
    <button
      type="button"
      title={keys ? `${label} (${keys})` : label}
      disabled={!isEnabled(id)}
      aria-pressed={pressed}
      onMouseDown={keepFocus}
      onClick={() => run(id, context)}
    >
      {label}
    </button>
  );
}

function Toolbar({ context }: { context: Context }) {
  const inEdit = edit.value !== undefined;
  const open = (which: 'help' | 'about') => () => {
    dialog.value = which;
  };
  return (
    <header class="toolbar">
      <div class="group">
        <Button id="new" context={context} />
        <Button id="open" context={context} />
        <Button id="save" context={context} />
        <Button id="exportGlb" context={context} />
      </div>
      <div class="group">
        <Button id="toggleMode" context={context} pressed={inEdit} />
        <Button id="vertexMode" context={context} pressed={inEdit && selectMode.value === 'vertex'} />
        <Button id="edgeMode" context={context} pressed={inEdit && selectMode.value === 'edge'} />
        <Button id="faceMode" context={context} pressed={inEdit && selectMode.value === 'face'} />
      </div>
      <div class="group">
        <Button id="grab" context={context} />
        <Button id="extrude" context={context} />
        <Button id="undo" context={context} />
        <Button id="redo" context={context} />
      </div>
      <span class="name">
        <span data-html2canvas-ignore>{doc.value.name || S.untitled}</span>
        {changed.value && <span class="changed" title={S.notSaved} aria-label={S.notSaved} role="img" />}
      </span>
      <div class="group">
        <Button id="fit" context={context} />
        <button
          type="button"
          aria-pressed={perspective.value}
          onMouseDown={keepFocus}
          onClick={() => {
            perspective.value = !perspective.value;
            context.view?.setPerspective(perspective.value);
          }}
        >
          {S.perspective}
        </button>
        <button type="button" onMouseDown={keepFocus} onClick={open('help')}>
          {S.help}
        </button>
        <button type="button" onMouseDown={keepFocus} onClick={openFeedback}>
          {S.feedback}
        </button>
        <button type="button" onMouseDown={keepFocus} onClick={open('about')}>
          {S.about}
        </button>
      </div>
    </header>
  );
}

function StatusBar() {
  const running = tool.value;
  const e = edit.value;
  let content: ComponentChildren;
  if (running)
    content = (
      <>
        <b data-testid="tool">{running.label}</b>
        <span class="numbers">{running.value}</span>
        <span>{running.hint}</span>
      </>
    );
  else if (e && selection.value) {
    const { verts, edges, faces } = selection.value;
    const { mesh } = e;
    content = (
      <>
        <b data-testid="mode">{S.editMode}</b>
        <span data-testid="counts">
          {S.vertices} {verts.length}/{mesh.verts().length}, {S.edges} {edges.length}/{mesh.edges().length},{' '}
          {S.faces} {faces.length}/{mesh.faces().length}
        </span>
        <span>{S.editHint}</span>
      </>
    );
  } else
    content = (
      <>
        <b data-testid="mode">{S.objectMode}</b>
        <span data-testid="counts">
          {S.objects} {selectedObjects.value.size}/{doc.value.objects.length}
        </span>
        <span>{S.objectHint}</span>
      </>
    );
  return <footer class="status">{content}</footer>;
}

function Notice() {
  const n = notice.value;
  if (!n) return null;
  return (
    <div class={`message ${n.kind}`} role="alert" data-testid="notice">
      <button
        type="button"
        aria-label={S.close}
        onClick={() => {
          notice.value = undefined;
        }}
      >
        ×
      </button>
      <strong>
        {n.file && <span data-html2canvas-ignore>"{n.file}" </span>}
        {n.title}
      </strong>
      <ul>
        {n.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function Dialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const which = dialog.value;
  useEffect(() => {
    if (which === 'none') ref.current?.close();
    else if (!ref.current?.open) ref.current?.showModal();
  }, [which]);
  const keys = Object.values(COMMANDS).filter((c) => c.keys);
  return (
    <dialog
      ref={ref}
      aria-label={which === 'help' ? S.help : S.about}
      onClose={() => {
        dialog.value = 'none';
      }}
    >
      {which === 'help' && (
        <>
          <h2>{S.help}</h2>
          <table>
            <tbody>
              {S.helpRows.map(([what, how]) => (
                <tr key={what}>
                  <th scope="row">{what}</th>
                  <td>{how}</td>
                </tr>
              ))}
              {keys.map((c) => (
                <tr key={c.label}>
                  <th scope="row">{c.label}</th>
                  <td>{c.keys}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {which === 'about' && (
        <>
          <h2>pocketmesh</h2>
          <p>{S.aboutText}</p>
          <p>
            <a href="licenses/index.html" target="_blank" rel="noreferrer">
              {S.aboutThirdParty}
            </a>
          </p>
        </>
      )}
      <form method="dialog">
        <button type="submit">{S.close}</button>
      </form>
    </dialog>
  );
}

function ViewHost({ context }: { context: Context }) {
  const ref = useRef<HTMLDivElement>(null);
  const element = context.view?.element;
  useEffect(() => {
    if (!element) return;
    ref.current?.append(element);
    element.focus();
  }, [element]);
  return (
    <div class="view" ref={ref}>
      {!element && <p class="no-view">{S.noWebgl}</p>}
    </div>
  );
}

export function App({ context }: { context: Context }) {
  return (
    <div class="app" data-tool={tool.value !== undefined}>
      <Toolbar context={context} />
      <main>
        <ViewHost context={context} />
        <Notice />
      </main>
      <StatusBar />
      <Dialog />
    </div>
  );
}
