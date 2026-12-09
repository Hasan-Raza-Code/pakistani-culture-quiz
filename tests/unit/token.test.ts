import { describe, expect, it } from "vitest";
import { hashToken, mintSessionToken, tokensMatch } from "@/lib/auth/token";

describe("session token", () => {
  it("mints a 256-bit base64url token and a sha256 hash", () => {
    const { token, tokenHash } = mintSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).toBe(hashToken(token));
  });

  it("mints a different token every time", () => {
    const first = mintSessionToken();
    const second = mintSessionToken();
    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it("matches the correct token against its hash", () => {
    const { token, tokenHash } = mintSessionToken();
    expect(tokensMatch(token, tokenHash)).toBe(true);
  });

  it("rejects a tampered token", () => {
    const { token, tokenHash } = mintSessionToken();
    const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    expect(tokensMatch(tampered, tokenHash)).toBe(false);
  });

  it("rejects a hash of a different length without throwing", () => {
    const { token } = mintSessionToken();
    expect(tokensMatch(token, "short")).toBe(false);
  });

  it("rejects an unrelated token", () => {
    const { tokenHash } = mintSessionToken();
    const other = mintSessionToken();
    expect(tokensMatch(other.token, tokenHash)).toBe(false);
  });
});
