/** Enough for an app many keystrokes behind, without keeping every version of a long document. */
const limit = 100;

/**
 * Tells an echo of our own `onChange` values from a real change by the app.
 * An app may pass values back late, so recent values not yet echoed are remembered.
 */
export class ValueSync {
  private pending: string[] = [];

  sent(html: string): void {
    this.pending.push(html);
    if (this.pending.length > limit) this.pending.shift();
  }

  /** `normalise` undoes harmless changes by the app, such as added line breaks between blocks. */
  shouldReplace(value: string, normalise: (html: string) => string = (html) => html): boolean {
    // The earliest match: the same value can be pending twice, as after typing a letter and deleting it.
    let index = this.pending.indexOf(value);
    if (index < 0 && this.pending.length) index = this.pending.indexOf(normalise(value));
    this.pending = index < 0 ? [] : this.pending.slice(index + 1);
    return index < 0;
  }
}
