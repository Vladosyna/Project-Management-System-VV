// A page reads its data again after every change, and a slow earlier answer may come back after a newer one: shown then, it
// would undo on the screen what was just saved. Only the last load of a page counts.
import { useState } from 'react';

/** Passes on the outcome of the newest promise alone; an overtaken one never settles. */
export function latestOnly() {
  let newest = 0;
  return <T>(load: Promise<T>): Promise<T> => {
    newest += 1;
    const mine = newest;
    return new Promise((resolve, reject) => {
      load.then(
        (value) => {
          if (mine === newest) resolve(value);
        },
        (error: unknown) => {
          if (mine === newest) reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  };
}

/** One per thing a page loads. */
export function useLatest() {
  const [latest] = useState(latestOnly);
  return latest;
}
