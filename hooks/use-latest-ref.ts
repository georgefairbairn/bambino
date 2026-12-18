import { useLayoutEffect, useRef } from 'react';

/**
 * A ref that always holds the latest value, for reading inside callbacks and
 * effects without making them depend on it. The ref is updated after render
 * (not during it), which is what the React Compiler needs to compile the
 * component (#508).
 */
export function useLatestRef<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
