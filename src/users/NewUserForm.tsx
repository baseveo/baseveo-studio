import { useState, type SubmitEvent } from 'react';

interface NewUserFormProps {
  /** Resolves to an error message to show, or null once the user exists. */
  readonly onCreate: (email: string, password: string) => Promise<string | null>;
  readonly onCancel: () => void;
}

/** Creates an account with a password, without an email. */
export function NewUserForm({ onCreate, onCancel }: NewUserFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const failure = await onCreate(email, password);
    setSaving(false);
    setError(failure);
  }

  return (
    <form className="row-form" aria-label="New user" onSubmit={(event) => void submit(event)}>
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
        Password
        <input
          type="password"
          required
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
      </label>
      <p>The user then signs in with this password; they receive no email.</p>
      {error !== null && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving}>
          Create
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
