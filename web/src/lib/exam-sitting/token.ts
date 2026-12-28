/** The secret in a candidate's link. Uses node:crypto, so import it on the server only. */
import { randomBytes } from "node:crypto";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** 32 random bytes as base64url: 43 characters, no padding. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The right shape to be a token. Whether it is anyone's is for the database to say. */
export function isToken(s: unknown): s is string {
  return typeof s === "string" && TOKEN_RE.test(s);
}
