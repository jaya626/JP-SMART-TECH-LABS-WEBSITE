// A customer can type anything as a name or note. Excel and Google Sheets run
// a cell that starts with = + - or @ as a formula, so those get a leading
// apostrophe, which shows them as plain text. Numbers stay numbers.
export const safeCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  const isNumber = /^[+-]?\d+(\.\d+)?$/.test(text);
  return /^[=+\-@\t\r]/.test(text) && !(isNumber && !text.startsWith("+")) ? `'${text}` : text;
};
