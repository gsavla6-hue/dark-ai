"use strict";
/* Print strong secrets for the OWNER to paste into the host's env vars.
   Never commit real values. Run: node scripts/generate-secrets.js */
const crypto = require("node:crypto");
console.log("# Paste these into your host (Render/Railway/VPS) environment variables.");
console.log("# Keep them private. Rotating LICENSE_SECRET invalidates all issued keys.");
console.log("LICENSE_SECRET=" + crypto.randomBytes(48).toString("base64url"));
console.log("ADMIN_TOKEN=" + crypto.randomBytes(36).toString("base64url"));
