import { useEffect, useState } from "react";

// Matches Tailwind's breakpoints. False until mounted, so the server render
// and the first client render agree.
export function useMinWidth(minWidth: number) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    // Old browsers and test pages without it get the narrow layout.
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(`(min-width: ${minWidth}px)`);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [minWidth]);
  return matches;
}
