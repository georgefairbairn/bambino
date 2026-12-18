import { useEffect, useState } from 'react';

/**
 * False on the first render, true from then on. For things that should only
 * happen on first mount, such as a Reanimated `entering` animation on a view
 * that can remount later, or web hydration.
 */
export function useHasMounted() {
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    // One deliberate re-render after the first commit; reading a ref during
    // render instead would stop the React Compiler compiling the caller.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHasMounted(true);
  }, []);
  return hasMounted;
}
