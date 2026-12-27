/**
 * Sends a file and says how much of it has left: fetch cannot.
 * @module
 */

/** A request with a file, as Studio gives it to fetch. */
export interface UploadRequest {
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Blob;
  readonly credentials?: RequestCredentials;
}

/** Sends a file; onProgress receives the part sent, from 0 to 1. Rejects when nothing answers. */
export type Upload = (
  url: string,
  request: UploadRequest,
  onProgress: (sent: number) => void,
) => Promise<Response>;

/** An upload with the browser's XMLHttpRequest. */
export const uploadWithProgress: Upload = (url, request, onProgress) =>
  new Promise((resolve, reject) => {
    const sending = new XMLHttpRequest();
    sending.open(request.method, url);
    sending.withCredentials = request.credentials === 'include';
    for (const [name, value] of Object.entries(request.headers)) {
      sending.setRequestHeader(name, value);
    }
    sending.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable && total > 0) {
        onProgress(loaded / total);
      }
    };
    sending.onload = () => {
      // A Response refuses a body with these statuses, even an empty one.
      const empty = sending.status === 204 || sending.status === 304;
      resolve(new Response(empty ? null : sending.responseText, { status: sending.status }));
    };
    sending.onerror = () => {
      reject(new TypeError('The upload failed.'));
    };
    sending.send(request.body);
  });
