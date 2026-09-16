/**
 * Vercel serverless entry point.
 *
 * Vercel auto-detects every file in /api as a function; vercel.json rewrites
 * all paths to this handler, so the Express app serves the whole API.
 * The app is built once per warm instance.
 */
import { createApp } from "../src/app.js";

let appPromise = null;

export default async function handler(req, res) {
  if (!appPromise) appPromise = createApp();
  try {
    const app = await appPromise;
    return app(req, res);
  } catch (err) {
    appPromise = null;
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        error: {
          code: "internal_error",
          message: `Failed to initialise the API: ${err.message}`,
        },
      }),
    );
  }
}
