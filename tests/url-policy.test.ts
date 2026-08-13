import { describe, expect, it } from "vitest";
import { isPublicIp, UrlPolicy, UrlPolicyError } from "../src/security/url-policy.js";

describe("isPublicIp", () => {
  it("accepts public IPv4 and IPv6 addresses", () => {
    expect(isPublicIp("8.8.8.8")).toBe(true);
    expect(isPublicIp("2001:4860:4860::8888")).toBe(true);
  });

  it("blocks private, loopback, link-local, and documentation ranges", () => {
    for (const address of ["10.0.0.1", "127.0.0.1", "169.254.1.2", "172.16.2.3", "192.168.1.1", "192.0.2.5", "::1", "fd00::1", "fe80::1", "2001:db8::1"]) {
      expect(isPublicIp(address), address).toBe(false);
    }
  });
});

describe("UrlPolicy.checkUrl", () => {
  it("allows HTTP(S) public destinations", () => {
    const policy = new UrlPolicy();
    expect(policy.checkUrl("https://example.com/path").hostname).toBe("example.com");
  });

  it("rejects credentials and non-web schemes", () => {
    const policy = new UrlPolicy();
    expect(() => policy.checkUrl("https://user:pass@example.com")).toThrow(UrlPolicyError);
    expect(() => policy.checkUrl("file:///etc/passwd")).toThrow(UrlPolicyError);
    expect(() => policy.checkUrl("javascript:alert(1)")).toThrow(UrlPolicyError);
  });

  it("rejects local hostnames and literal private addresses", () => {
    const policy = new UrlPolicy();
    expect(() => policy.checkUrl("http://localhost:3000")).toThrow(UrlPolicyError);
    expect(() => policy.checkUrl("http://service.internal")).toThrow(UrlPolicyError);
    expect(() => policy.checkUrl("http://127.0.0.1")).toThrow(UrlPolicyError);
    expect(() => policy.checkUrl("http://[::1]")).toThrow(UrlPolicyError);
  });

  it("matches allowlisted domains without suffix confusion", () => {
    const policy = new UrlPolicy(["example.com"]);
    expect(policy.checkUrl("https://docs.example.com").hostname).toBe("docs.example.com");
    expect(() => policy.checkUrl("https://notexample.com")).toThrow(/outside this task's allowlist/);
  });
});
