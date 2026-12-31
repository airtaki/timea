/** The same text twice: with digits for the screen, with words for the voice. */
export interface Text {
  display: string;
  speech: string;
}

/**
 * Builds the displayed and the spoken text from one template. A plain string
 * goes into both.
 */
export function say(
  parts: TemplateStringsArray,
  ...values: (Text | string)[]
): Text {
  const build = (form: keyof Text) =>
    parts.reduce((text, part, i) => {
      const value = values[i - 1]!;
      return text + (typeof value === "string" ? value : value[form]) + part;
    });
  return { display: build("display"), speech: build("speech") };
}

/** "Two" and "2" in one: the digits for the screen, the words for the voice. */
export function text(display: string | number, speech: string): Text {
  return { display: String(display), speech };
}
