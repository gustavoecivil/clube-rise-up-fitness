import { json } from "../_shared/auth.js";
import { MISSIONS } from "../_shared/missions.js";
export async function onRequestGet() {
  return json({ missions: MISSIONS }, 200, { "Cache-Control": "public, max-age=300" });
}
