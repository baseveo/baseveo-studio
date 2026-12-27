import { useState, type SubmitEvent } from 'react';

import { ApiError, errorMessage, type ApiClient } from '../api/client';
import { parseMetadata, type Metadata } from './metadata';

interface InviteUserFormProps {
  readonly client: ApiClient;
  readonly onInvited: () => void;
  readonly onCancel: () => void;
}

/** Creates an account for an address and sends it an invitation link. */
export function InviteUserForm({ client, onInvited, onCancel }: InviteUserFormProps) {
  const [email, setEmail] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    let metadata: Metadata | undefined;
    if (text.trim() !== '') {
      const parsed = parseMetadata(text);
      if ('error' in parsed) {
        setError(parsed.error);
        return;
      }
      metadata = parsed.metadata;
    }
    setSending(true);
    try {
      await client.inviteUser(email, metadata);
      onInvited();
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.code === 'email_taken'
          ? 'This address already has an account.'
          : errorMessage(caught),
      );
      setSending(false);
    }
  }

  return (
    <form className="row-form" aria-label="Invite user" onSubmit={(event) => void submit(event)}>
      <label>
        Email
        <input
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
      </label>
      <label>
        User metadata (JSON, optional)
        <textarea
          rows={3}
          spellCheck={false}
          placeholder='{"name": "Alice"}'
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </label>
      <p>The account is created now. The link of the email signs the user in.</p>
      {error !== null && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={sending}>
          Send invitation
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
