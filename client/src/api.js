async function handle(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed with status ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function getStatus() {
  return fetch("/api/status").then(handle);
}

export function identifyCard(frontFile, backFile) {
  const formData = new FormData();
  formData.append("photoFront", frontFile);
  if (backFile) formData.append("photoBack", backFile);
  return fetch("/api/cards/identify", { method: "POST", body: formData }).then(handle);
}

export function createCard(payload) {
  return fetch("/api/cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(handle);
}

export function listCards() {
  return fetch("/api/cards").then(handle);
}

export function getCard(id) {
  return fetch(`/api/cards/${id}`).then(handle);
}

export function refreshPrice(id) {
  return fetch(`/api/cards/${id}/refresh-price`, { method: "POST" }).then(handle);
}

export function deleteCard(id) {
  return fetch(`/api/cards/${id}`, { method: "DELETE" }).then(handle);
}

// photoFilename is a full URL (Cloudinary) or a server-relative path
// ("/uploads/x.jpg") for newer cards; older saved cards may have a bare
// filename instead, which still needs the /uploads/ prefix.
export function photoUrl(photoFilename) {
  if (!photoFilename) return "";
  return /^https?:\/\//.test(photoFilename) || photoFilename.startsWith("/")
    ? photoFilename
    : `/uploads/${photoFilename}`;
}
