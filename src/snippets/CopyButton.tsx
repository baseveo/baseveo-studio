import { useState } from 'react';

/** Copies text to the clipboard; replaced in tests. */
export type CopyText = (text: string) => Promise<void>;

interface CopyButtonProps {
  readonly text: string;
  /** What is copied, for the button's name: "Copy API URL". */
  readonly label: string;
  readonly copyText?: CopyText | undefined;
}

/** A button that copies text, and says whether it could. */
export function CopyButton({
  text,
  label,
  copyText = (value) => navigator.clipboard.writeText(value),
}: CopyButtonProps) {
  const [outcome, setOutcome] = useState<{ text: string; message: string } | null>(null);

  async function copy() {
    try {
      await copyText(text);
      setOutcome({ text, message: 'Copied' });
    } catch {
      setOutcome({ text, message: 'The clipboard is not available: select the text and copy it.' });
    }
  }

  return (
    <span className="copy">
      <button type="button" aria-label={`Copy ${label}`} onClick={() => void copy()}>
        Copy
      </button>
      {/* Another text under the same button has not been copied. */}
      <small role="status">{outcome?.text === text ? outcome.message : ''}</small>
    </span>
  );
}
