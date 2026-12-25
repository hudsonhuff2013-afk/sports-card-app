import crypto from "crypto";

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

export function isImageStoreConfigured() {
  return Boolean(CLOUD_NAME && API_KEY && API_SECRET);
}

// Cloudinary's signed-upload scheme: sort every param you're sending
// (besides file/api_key/signature itself) alphabetically, join as
// "key=value&key=value", append the API secret, then SHA1 the whole string.
function buildSignature(params) {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto
    .createHash("sha1")
    .update(toSign + API_SECRET)
    .digest("hex");
}

// Uploads an image buffer to Cloudinary's free tier and returns its permanent
// HTTPS URL. Used so card photos survive a redeploy/restart instead of living
// on local disk, which a host with no persistent volume (e.g. Render's free
// tier) wipes.
export async function uploadImage(buffer, mediaType) {
  if (!isImageStoreConfigured()) {
    throw Object.assign(new Error("Cloudinary is not configured on the server."), { statusCode: 503 });
  }

  const timestamp = Math.round(Date.now() / 1000);
  const signature = buildSignature({ timestamp });

  const form = new FormData();
  form.append("file", `data:${mediaType};base64,${buffer.toString("base64")}`);
  form.append("api_key", API_KEY);
  form.append("timestamp", String(timestamp));
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Cloudinary upload failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  return data.secure_url;
}
