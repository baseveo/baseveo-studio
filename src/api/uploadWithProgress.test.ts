import { createApiClient } from './client';
import { uploadWithProgress } from './uploadWithProgress';

/** The parts of XMLHttpRequest that an upload uses, answered by the test. */
class FakeRequest {
  static last: FakeRequest;
  readonly upload: { onprogress?: (event: object) => void } = {};
  readonly headers: Record<string, string> = {};
  onload: () => void = () => undefined;
  onerror: () => void = () => undefined;
  withCredentials = false;
  status = 0;
  responseText = '';
  opened: string[] = [];
  body: unknown;

  constructor() {
    FakeRequest.last = this;
  }
  open(method: string, url: string) {
    this.opened = [method, url];
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
}

const client = createApiClient({
  baseURL: 'https://studio.example.com/api',
  headers: () => ({ 'X-Host': 'yes' }),
  credentials: 'include',
  upload: uploadWithProgress,
});

beforeEach(() => {
  vi.stubGlobal('XMLHttpRequest', FakeRequest);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploads with progress', () => {
  it('sends the file as fetch would and tells how much has left', async () => {
    const file = new File(['x'], 'a.txt', { type: 'text/plain' });
    const progress = vi.fn<(sent: number) => void>();
    const uploading = client.uploadObject('photos', 'a b.txt', file, {
      upsert: true,
      onProgress: progress,
    });
    const request = FakeRequest.last;

    request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    request.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
    request.status = 201;
    const answer = {
      bucket: 'photos',
      name: 'a b.txt',
      size: 1,
      content_type: 'text/plain',
      created_at: '2026-12-05T10:00:00Z',
      updated_at: '2026-12-05T10:00:00Z',
    };
    request.responseText = JSON.stringify(answer);
    request.onload();

    expect(await uploading).toEqual(answer);
    expect(progress.mock.calls).toEqual([[0.25]]);
    expect(request.opened).toEqual([
      'POST',
      'https://studio.example.com/api/storage/v1/object/photos/a%20b.txt',
    ]);
    expect(request.headers).toEqual({
      'Content-Type': 'text/plain',
      'X-Host': 'yes',
      'X-Upsert': 'true',
    });
    expect(request.withCredentials).toBe(true);
    expect(request.body).toBe(file);
  });

  it('reports a refusal and a lost connection like any other request', async () => {
    const send = () =>
      client.uploadObject('photos', 'a', new Blob(['x']), { onProgress: () => undefined });

    const refused = send();
    FakeRequest.last.status = 413;
    FakeRequest.last.responseText = '{"error":"file_too_large","message":"too large"}';
    FakeRequest.last.onload();
    await expect(refused).rejects.toMatchObject({ status: 413, code: 'file_too_large' });

    const lost = send();
    FakeRequest.last.onerror();
    await expect(lost).rejects.toMatchObject({ code: 'network_error' });
  });
});
