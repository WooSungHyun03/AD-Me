import { useSyncExternalStore } from "react";
const subscribe = () => () => {};
// False in server HTML and during hydration, true once React handlers are attached. Disable actions until then so
// an early click on a slow network is not lost or submitted natively.
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
