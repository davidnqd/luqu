// The bundle's entry: run the demo against the page's window.
import { startDemo } from "./app.js";

if (typeof window !== "undefined") startDemo(window);
