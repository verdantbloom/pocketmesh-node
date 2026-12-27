import { withoutQuotes } from './quotes.ts';
import { cage, items } from './scene.ts';
import { doc, notice } from './store.ts';

interface FeedbackClient {
  configure(options: object): void;
  open(): Promise<void>;
}
declare global {
  interface Window {
    /** From public/feedback/feedback.js. Missing when that file did not load. */
    FeedbackIntake?: FeedbackClient;
  }
}

/** What a report says about the app. Reports are public: no names, and nothing out of the document but counts. */
function state(renderer: string): object {
  const n = notice.value;
  const errors = n ? [n.title, ...n.lines] : [];
  const shown = cage.value ? [cage.value, ...items.value] : items.value;
  return {
    renderer,
    objects: doc.value.objects.length,
    triangles: shown.reduce((sum, item) => sum + item.display.face.length, 0),
    errors: errors.map(withoutQuotes),
  };
}

/** `draw` draws the 3D view at once: its canvas is empty again as soon as the browser has shown it. */
export function setUpFeedback(version: string, renderer = 'none', draw?: () => void): void {
  window.FeedbackIntake?.configure({
    version,
    title: 'pocketmesh',
    getState: () => state(renderer),
    beforePicture: draw,
    chips: [
      ['bug', 'Bug'],
      ['idea', 'Idea'],
      ['love', 'I love it'],
      ['confusing', 'Confusing'],
      ['slow', 'Too slow'],
    ],
    texts: {
      title: 'Feedback',
      placeholder: 'What happened, or what would you like?',
      notice:
        'Your message and picture will be public on GitHub, with the app version and your browser type. Leave out anything private.',
      failed: 'This could not be sent. Nothing has left your device, and your words are still here.',
    },
  });
}

export function openFeedback(): void {
  if (window.FeedbackIntake) void window.FeedbackIntake.open();
  else
    notice.value = {
      title: 'The feedback form did not load',
      lines: ['Reload the page to try again.'],
      kind: 'error',
    };
}

/** While the form is open the keys belong to it. */
export const feedbackIsOpen = (): boolean => document.querySelector('.fbi-sheet') !== null;
