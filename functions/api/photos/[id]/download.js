import { servePhoto } from "../../../_shared/serve.js";
export const onRequestGet = (ctx) => servePhoto(ctx, "download");
