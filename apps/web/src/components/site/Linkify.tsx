import { Fragment } from "react";

/**
 * Matches a link inside free text. Trailing punctuation is left out so a URL
 * at the end of a sentence does not swallow the full stop or the bracket
 * someone wrapped it in.
 */
const URL_RE =
  /((?:https?:\/\/|ttps?:\/\/|www\.)[^\s<>"'()]+[^\s<>"'().,;:!?])/gi;

/**
 * Turns matched text into an href.
 *
 * `ttps://` is accepted on purpose: a link pasted into a phone keyboard
 * regularly arrives with its first character missing, and the result is
 * still plainly a link. The stored text is left exactly as typed — only
 * where it points is repaired.
 */
function href(text: string): string {
  if (/^ttps?:\/\//i.test(text)) return `h${text}`;
  if (/^www\./i.test(text)) return `https://${text}`;
  return text;
}

/** Renders text with any links in it clickable. */
export function Linkify({ text }: { text: string }) {
  // The pattern has one capturing group, so split puts every match at an
  // odd index. Testing each part again would be wrong as well as redundant:
  // a /g regex carries lastIndex between calls.
  const parts = text.split(URL_RE);

  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={href(part)}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-medium text-primary-700 underline underline-offset-2"
          >
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        )
      )}
    </>
  );
}
