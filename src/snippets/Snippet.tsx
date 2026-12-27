import { CopyButton, type CopyText } from './CopyButton';

interface SnippetProps {
  readonly title: string;
  readonly code: string;
  readonly copyText?: CopyText | undefined;
}

/** Code to copy, under its title. */
export function Snippet({ title, code, copyText }: SnippetProps) {
  return (
    <figure className="snippet" aria-label={title}>
      <figcaption>
        <span>{title}</span>
        <CopyButton text={code} label={title} copyText={copyText} />
      </figcaption>
      <pre>{code}</pre>
    </figure>
  );
}
