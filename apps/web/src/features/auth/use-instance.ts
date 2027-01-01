import { useEffect, useState } from "react";
import { signInMethods } from "./auth-api";

/** Whether this instance is cuentalibre Cloud (it charges for a plan) and whether it reads documents with AI. */
export function useInstance() {
  const [instance, setInstance] = useState({ billing: false, ai: false });
  useEffect(() => {
    let active = true;
    void signInMethods().then(({ billing, ai }) => active && setInstance({ billing, ai }));
    return () => {
      active = false;
    };
  }, []);
  return instance;
}
