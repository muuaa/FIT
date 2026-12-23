import { useEffect, useRef } from 'react';

/** For a row of tabs that scrolls sideways: keeps the selected one (aria-selected) on screen. */
export function useSelectedInView(selected: string) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [selected]);
  return row;
}
