import { atom } from "jotai";

/** True once the visitor shuts the computer down. MainLayout then shows only the white room (PORT-82). */
export const poweredOffAtom = atom(false);
