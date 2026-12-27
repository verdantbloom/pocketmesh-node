/**
 * Messages quote names and pieces of the file, long ones cut short with "...". Leaves out everything from the first
 * quote to the last, since a name may have quotes in it, and what the browser says about text that is not JSON.
 */
export const withoutQuotes = (message: string): string =>
  message.replace(/^(The file is not valid JSON).*/s, '$1.').replace(/".*("|\.\.\.|…)/s, '"…"');
