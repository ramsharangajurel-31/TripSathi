// Lets Node run the client's plain-JavaScript helpers in tests. The app uses
// imports without ".js" (Vite adds it); this adds it back for Node. No new dependency.
import { register } from "node:module";

register(new URL("./resolve-hook.mjs", import.meta.url));
