import { baseName } from './folderTree';
import type { Uploads } from './useUploads';

/** The files on their way, each with its progress, or what stopped it. */
export function UploadList({ uploads, replace, dismiss }: Omit<Uploads, 'add'>) {
  if (uploads.length === 0) {
    return null;
  }
  return (
    <ul className="uploads" aria-label="Uploads">
      {uploads.map((upload) => {
        const name = baseName(upload.name);
        return (
          <li key={upload.id}>
            <span>{upload.name}</span>
            {(upload.state === 'waiting' || upload.state === 'sending') && (
              <progress
                aria-label={`Upload of ${name}`}
                {...(upload.state === 'waiting'
                  ? { value: 0 }
                  : upload.sent === null
                    ? {}
                    : { value: upload.sent })}
              />
            )}
            {upload.state === 'done' && <span role="status">Uploaded</span>}
            {upload.state === 'failed' && <span role="alert">{upload.error}</span>}
            {upload.state === 'exists' && (
              <>
                <span role="alert">A file already has this name.</span>
                <button
                  type="button"
                  className="danger"
                  aria-label={`Replace ${name}`}
                  onClick={() => {
                    replace(upload);
                  }}
                >
                  Replace
                </button>
              </>
            )}
            {(upload.state === 'exists' || upload.state === 'failed') && (
              <button
                type="button"
                aria-label={`Skip ${name}`}
                onClick={() => {
                  dismiss(upload.id);
                }}
              >
                Skip
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
