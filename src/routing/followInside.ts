import type { MouseEvent } from 'react';

import type { StudioLocation } from './location';

/** Moves within Studio without reloading the page, unless the user asked for a new tab. */
export function followInside(
  event: MouseEvent<HTMLAnchorElement>,
  location: StudioLocation,
  path: string,
) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  event.preventDefault();
  location.navigate(path);
}
