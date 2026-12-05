import { useEffect, useRef, useState } from 'react';

// Reports whether an element is on screen, so idle animations can pause when it is not.
export function useInView() {
  const ref = useRef(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, inView];
}
