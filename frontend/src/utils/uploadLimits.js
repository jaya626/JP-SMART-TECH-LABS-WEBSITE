// The server takes 60 MB in one request; a little is kept for the form itself.
const MAX_TOTAL_BYTES = 59 * 1024 * 1024;

export const TOTAL_UPLOAD_MESSAGE =
  "Your files are more than 60 MB together. Use smaller files or send them in separate requests.";

export const isTotalTooLarge = (files) =>
  files.reduce((total, file) => total + Number(file?.size || 0), 0) > MAX_TOTAL_BYTES;
