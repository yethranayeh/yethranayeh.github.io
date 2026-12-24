/** @format */
// The library's stylesheet comes first, so that the site's own styles win where the two are equal.
import "react95-tailwind/styles.css";
import "@/styles/globals.scss";

import { AppProvider } from "./provider";
import { ScanLineEffect } from "./components/ScanLineEffect";

const App = () => (
  <AppProvider>
    <ScanLineEffect />
  </AppProvider>
);

export default App;
