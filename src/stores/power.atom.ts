import { atom } from "jotai";

/** True once the visitor shuts the computer down. MainLayout then shows only the white room. */
export const poweredOffAtom = atom(false);
