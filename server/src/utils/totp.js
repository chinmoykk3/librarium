const crypto = require("node:crypto");

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_LOOKUP = Object.freeze(
  Object.fromEntries(
    BASE32_ALPHABET.split("").map((char, index) => [char, index])
  )
);

/**
 * Encodes a Buffer into an unpadded RFC 4648 Base32 string.
 * @param {Buffer} buffer
 * @returns {string}
 */
function base32Encode(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError("Buffer expected for base32Encode");
  }
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
 * Generates a cryptographically random RFC 4648 Base32 secret.
 * @param {number} [bytes=20]
 * @returns {string}
 */
function generateBase32Secret(bytes = 20) {
  const size = Number.isInteger(bytes) && bytes > 0 ? bytes : 20;
  return base32Encode(crypto.randomBytes(size));
}

/**
 * Decodes an RFC 4648 Base32 string (ignoring spaces, hyphens, and '=' padding) to a Buffer.
 * @param {string} str
 * @returns {Buffer}
 */
function base32Decode(str) {
  if (typeof str !== "string") {
    throw new TypeError("Base32 secret must be a string");
  }

  const cleaned = str
    .toUpperCase()
    .replace(/[\s-]+/g, "")
    .replace(/=+$/g, "");

  if (!cleaned) {
    throw new Error("Base32 secret must not be empty");
  }

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const idx = BASE32_LOOKUP[ch];
    if (idx === undefined) {
      throw new Error(`Invalid Base32 character: ${ch}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates an RFC 6238 TOTP token for the given Base32 secret.
 * @param {string} secretBase32
 * @param {object} [opts]
 * @param {number} [opts.timestamp=Date.now()] Unix epoch in milliseconds
 * @param {number} [opts.stepSeconds=30] Time step duration in seconds
 * @param {number} [opts.digits=6] OTP digit length
 * @param {string} [opts.algorithm="sha1"] HMAC digest algorithm
 * @param {number} [opts.counter] Optional explicit time-step counter override
 * @returns {string}
 */
function generateTotpToken(secretBase32, opts = {}) {
  const stepSeconds =
    Number.isFinite(Number(opts.stepSeconds)) && Number(opts.stepSeconds) > 0
      ? Math.floor(Number(opts.stepSeconds))
      : 30;
  const digits =
    Number.isInteger(opts.digits) && opts.digits >= 4 && opts.digits <= 10
      ? opts.digits
      : 6;
  const algorithm =
    typeof opts.algorithm === "string" && opts.algorithm.trim()
      ? opts.algorithm.trim().toLowerCase()
      : "sha1";
  const timestamp =
    opts.timestamp !== undefined ? Number(opts.timestamp) : Date.now();

  const counter =
    opts.counter !== undefined
      ? Math.floor(Number(opts.counter))
      : Math.floor(Math.floor(timestamp / 1000) / stepSeconds);

  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(Math.max(0, counter)), 0);

  const hmac = crypto.createHmac(algorithm, key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, "0");
}

/**
 * Verifies an RFC 6238 TOTP token against a Base32 secret within +/- window steps (default 1 = +/-30s).
 * @param {string} secretBase32
 * @param {string} token
 * @param {object} [opts]
 * @param {number} [opts.window=1] Allowed step drift in either direction
 * @param {number} [opts.timestamp=Date.now()] Unix epoch in milliseconds
 * @param {number} [opts.stepSeconds=30] Time step duration in seconds
 * @param {number} [opts.digits=6] OTP digit length
 * @param {string} [opts.algorithm="sha1"] HMAC digest algorithm
 * @returns {boolean}
 */
function verifyTotpToken(secretBase32, token, opts = {}) {
  if (typeof secretBase32 !== "string" || !secretBase32.trim()) {
    return false;
  }
  if (token === undefined || token === null) {
    return false;
  }

  const digits =
    Number.isInteger(opts.digits) && opts.digits >= 4 && opts.digits <= 10
      ? opts.digits
      : 6;
  const normalizedToken = String(token).trim().replace(/\s+/g, "");
  if (!new RegExp(`^\\d{${digits}}$`).test(normalizedToken)) {
    return false;
  }

  const stepSeconds =
    Number.isFinite(Number(opts.stepSeconds)) && Number(opts.stepSeconds) > 0
      ? Math.floor(Number(opts.stepSeconds))
      : 30;
  const windowSize =
    Number.isInteger(opts.window) && opts.window >= 0 ? opts.window : 1;
  const timestamp =
    opts.timestamp !== undefined ? Number(opts.timestamp) : Date.now();
  const currentCounter = Math.floor(Math.floor(timestamp / 1000) / stepSeconds);

  const providedBuf = Buffer.from(normalizedToken, "utf8");
  let matched = false;

  try {
    for (let delta = -windowSize; delta <= windowSize; delta += 1) {
      const candidate = generateTotpToken(secretBase32, {
        ...opts,
        stepSeconds,
        digits,
        counter: currentCounter + delta,
      });
      const candidateBuf = Buffer.from(candidate, "utf8");
      if (
        providedBuf.length === candidateBuf.length &&
        crypto.timingSafeEqual(providedBuf, candidateBuf)
      ) {
        matched = true;
      }
    }
  } catch {
    return false;
  }

  return matched;
}

/**
 * Builds an otpauth://totp URI compatible with authenticator apps.
 * @param {{ secret: string, accountName?: string, issuer?: string, digits?: number, period?: number, algorithm?: string }} params
 * @returns {string}
 */
function buildOtpAuthUri({
  secret,
  accountName = "user",
  issuer = "Librarium",
  digits = 6,
  period = 30,
  algorithm = "SHA1",
} = {}) {
  if (!secret || typeof secret !== "string") {
    throw new Error("TOTP secret is required to build otpauth URI");
  }
  const safeIssuer = String(issuer || "Librarium").trim() || "Librarium";
  const safeAccount = String(accountName || "user").trim() || "user";
  const label = `${encodeURIComponent(safeIssuer)}:${encodeURIComponent(
    safeAccount
  )}`;

  const query = new URLSearchParams({
    secret: secret.trim().toUpperCase(),
    issuer: safeIssuer,
    algorithm: String(algorithm || "SHA1").toUpperCase(),
    digits: String(digits),
    period: String(period),
  });

  return `otpauth://totp/${label}?${query.toString()}`;
}

module.exports = {
  generateBase32Secret,
  base32Encode,
  base32Decode,
  generateTotpToken,
  verifyTotpToken,
  buildOtpAuthUri,
};
