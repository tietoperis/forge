/** A .forge/ file is missing something, unreadable or does not match its schema. */
export class StateError extends Error {
  readonly file: string;

  constructor(file: string, message: string, options?: { cause?: unknown }) {
    super(`${file}: ${message}`, options);
    this.name = "StateError";
    this.file = file;
  }
}
