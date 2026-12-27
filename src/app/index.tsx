/** @format */
// The library's stylesheet comes first, so that the site's own styles win where the two are equal.
import "react95-tailwind/styles.css";
import "@/styles/globals.scss";

import { getVisitorNumber } from "@/utils/visitorNumber";

import { AppProvider } from "./provider";
import { ScanLineEffect } from "./components/ScanLineEffect";

// Opening the site counts as a visit, whether or not the page with the counter is shown.
void getVisitorNumber();

const App = () => (
  <AppProvider>
    <ScanLineEffect />
  </AppProvider>
);

export default App;
