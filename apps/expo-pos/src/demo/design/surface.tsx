import React, { createContext, useContext } from 'react';

/** `flat`: tinted without shadow. `plain`: a card draws nothing of its own, the surface around it is the card. */
type Surface = false | 'flat' | 'plain';
const Flat = createContext<Surface>(false);

/** Set inside a white surface: `Card`, `ListGroup` and `ListRow` lie flat on the canvas tone there, so no card floats in a card. */
export const useOnSurface = () => useContext(Flat);

/** Marks its children as lying on a white surface. A `Sheet` starts afresh with `as={false}`. */
export function OnSurface({ as = 'flat', children }: { as?: Surface; children?: React.ReactNode }) {
  return <Flat.Provider value={as}>{children}</Flat.Provider>;
}
