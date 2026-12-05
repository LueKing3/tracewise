import { useEffect, useRef } from 'react';

// Gives an element a very slight perspective response to the pointer by writing
// --tilt-x / --tilt-y on it. Only on devices with a real hover pointer, and never
// when reduced motion is requested. The element's own CSS transition smooths it.
export function usePointerTilt({ maxX = 2, maxY = 3.5, disabled = false } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || disabled) return undefined;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined;

    let frame = 0;
    const apply = (x, y) => {
      node.style.setProperty('--tilt-x', `${x.toFixed(2)}deg`);
      node.style.setProperty('--tilt-y', `${y.toFixed(2)}deg`);
    };

    const onMove = (event) => {
      const { clientX, clientY } = event;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
        // The side under the pointer dips away, like a plate resting on a pivot.
        apply(-ny * maxX, nx * maxY);
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(frame);
      apply(0, 0);
    };

    node.addEventListener('pointermove', onMove);
    node.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', onLeave);
      node.style.removeProperty('--tilt-x');
      node.style.removeProperty('--tilt-y');
    };
  }, [disabled, maxX, maxY]);

  return ref;
}
