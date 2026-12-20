import { getDefaultStore } from "jotai";

import { poweredOffAtom } from "@/stores/power.atom";

/** Shuts the computer down: MainLayout swaps the desktop or the login page for the white room. */
function shutdown() {
  getDefaultStore().set(poweredOffAtom, true);
}
export const computer = { shutdown };
