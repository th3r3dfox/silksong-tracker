import { defineConfig } from "vite";
import { BASE_PATH, SITE_URL } from "./src/constants.ts"; // eslint-disable-line @typescript-eslint/no-restricted-imports

export default defineConfig({
  base: BASE_PATH,

  // Also replaces "%SITE_URL%" in "index.html".
  define: {
    "import.meta.env.SITE_URL": JSON.stringify(SITE_URL),
  },
});
