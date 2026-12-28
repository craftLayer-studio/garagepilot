import { describe, expect, it } from "vitest";
import { clientIp, rateLimit } from "./rate-limit";

describe("rate limit", () => {
  it("allows up to max per window, then resets", () => {
    const k = `t-${Math.random()}`;
    expect(rateLimit(k, 2, 1000, 0)).toBe(true);
    expect(rateLimit(k, 2, 1000, 10)).toBe(true);
    expect(rateLimit(k, 2, 1000, 20)).toBe(false);
    expect(rateLimit(k, 2, 1000, 1001)).toBe(true);
  });
});

describe("client IP", () => {
  const from = (headers: Record<string, string>) => clientIp(new Request("http://localhost/", { headers }));

  it("trusts the address Cloudflare sets over anything the caller sends", () => {
    expect(from({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" })).toBe("203.0.113.7");
  });

  it("falls back to the first forwarded address, then to local", () => {
    expect(from({ "x-forwarded-for": "1.2.3.4, 9.9.9.9" })).toBe("1.2.3.4");
    expect(from({ "x-real-ip": "5.6.7.8" })).toBe("local");
    expect(from({})).toBe("local");
  });
});
