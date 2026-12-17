import { useState } from 'react';

/**
 * Returns `value`, or the last defined value while it is undefined (a Convex
 * query reloading after its arguments change), so the screen doesn't flash an
 * empty state. Kept in state rather than a ref so render stays pure for the
 * React Compiler (#508).
 */
export function useLastDefined<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}
