import type { User } from '../api/schemas';
import { isBanned } from './userState';

/** What sets an account apart: anonymous, not confirmed, banned. */
export function UserBadges({ user }: { readonly user: User }) {
  return (
    <span className="badges">
      {user.is_anonymous ? (
        <span className="badge off">Anonymous</span>
      ) : user.email_confirmed_at === null ? (
        <span className="badge off">Not confirmed</span>
      ) : (
        <span className="badge on">Confirmed</span>
      )}
      {isBanned(user) && <span className="badge banned">Banned</span>}
    </span>
  );
}
