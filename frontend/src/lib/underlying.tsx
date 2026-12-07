import { createContext, useContext } from "react";

/** Which index the strategy on screen is for, so labels say BANKNIFTY instead of NIFTY. */
export const UnderlyingCtx = createContext<string>("NIFTY");
export const useUnderlying = () => useContext(UnderlyingCtx);
