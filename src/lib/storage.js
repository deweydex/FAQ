// All localStorage access for the app goes through here, so the key names
// exist in exactly one place. Nothing here is committed to the repo — this
// is browser storage on Josh's own device, populated by pasting the PAT into
// the token entry screen.
const TOKEN_KEY = 'wa_token';
const TOKEN_EXPIRY_KEY = 'wa_token_expiry';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_EXPIRY_KEY);
}

export function hasToken() {
  return Boolean(getToken());
}

export function getTokenExpiry() {
  return localStorage.getItem(TOKEN_EXPIRY_KEY);
}

export function setTokenExpiry(expiry) {
  if (expiry) localStorage.setItem(TOKEN_EXPIRY_KEY, expiry);
}
