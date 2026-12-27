import type { Policy } from '../api/schemas';

interface PolicyItemProps {
  readonly policy: Policy;
  /** Whether the deletion waits for its second click. */
  readonly confirming?: boolean;
  readonly working?: boolean;
  /** Without these, the policy is only shown. */
  readonly onEdit?: () => void;
  readonly onDelete?: () => void;
  readonly onConfirm?: () => void;
  readonly onCancel?: () => void;
}

/** One policy of a list: what it lets through, to whom, and its actions. */
export function PolicyItem({
  policy,
  confirming = false,
  working = false,
  onEdit,
  onDelete,
  onConfirm,
  onCancel,
}: PolicyItemProps) {
  return (
    <li>
      <div>
        <strong>{policy.name}</strong>
        <span className="policy-meta">
          {policy.command === 'ALL' ? 'all commands' : policy.command} · {policy.roles.join(', ')}
          {!policy.permissive && ' · restrictive'}
        </span>
        {policy.using !== null && (
          <code>
            <span>using</span> {policy.using}
          </code>
        )}
        {policy.with_check !== null && (
          <code>
            <span>with check</span> {policy.with_check}
          </code>
        )}
      </div>
      {onEdit !== undefined && (
        <div className="actions">
          {confirming ? (
            <>
              <button type="button" className="danger" disabled={working} onClick={onConfirm}>
                Confirm deletion
              </button>
              <button type="button" onClick={onCancel}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onEdit}>
                Edit
              </button>
              <button type="button" onClick={onDelete}>
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
