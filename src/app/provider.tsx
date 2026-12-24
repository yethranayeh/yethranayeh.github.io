import type { PropsWithChildren } from "react";
import { ThemeProvider } from "react95-tailwind";
import { RouterProvider } from "react-router-dom";
import router from "./router";

export const AppProvider = (props: PropsWithChildren) => (
  <ThemeProvider theme="original">
    {props.children}
    <RouterProvider router={router} />
  </ThemeProvider>
);
