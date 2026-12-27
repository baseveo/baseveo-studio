import type { ReactNode } from 'react';

import type { UserOrder, UserSort } from '../api/client';

interface UserSortHeaderProps {
  readonly by: UserSort;
  readonly order: UserOrder;
  readonly onSort: (order: UserOrder) => void;
  readonly children: ReactNode;
}

/**
 * A column header that sorts the users: addresses from A and dates from the latest, then the other
 * way at each click.
 */
export function UserSortHeader({ by, order, onSort, children }: UserSortHeaderProps) {
  const direction = order.sort === by ? order.direction : undefined;
  const first = by === 'email' ? 'asc' : 'desc';
  const next = direction === undefined ? first : direction === 'asc' ? 'desc' : 'asc';
  return (
    <th
      scope="col"
      aria-sort={
        direction === undefined ? undefined : direction === 'asc' ? 'ascending' : 'descending'
      }
    >
      <button
        type="button"
        className="sort"
        onClick={() => {
          onSort({ sort: by, direction: next });
        }}
      >
        {children}
        {direction !== undefined && (
          <span aria-hidden="true"> {direction === 'asc' ? '↑' : '↓'}</span>
        )}
      </button>
    </th>
  );
}
