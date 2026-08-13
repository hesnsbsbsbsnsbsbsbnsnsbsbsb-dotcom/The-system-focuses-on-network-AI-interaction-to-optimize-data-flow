import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

const blockedHostSuffixes = [".localhost", ".local", ".internal", ".home", ".lan"];

const blockedIpv4Ranges: Array<[number, number]> = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0a80000, 16],
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4],
];

function ipv4ToNumber(address: string): number | undefined {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return undefined;
  }
  return (((octets[0] ?? 0) << 24) | ((octets[1] ?? 0) << 16) | ((octets[2] ?? 0) << 8) | (octets[3] ?? 0)) >>> 0;
}

function ipv4InRange(value: number, network: number, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (value & mask) === (network & mask);
}

export function isPublicIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const value = ipv4ToNumber(address);
    return value !== undefined && !blockedIpv4Ranges.some(([network, prefix]) => ipv4InRange(value, network, prefix));
  }
  if (family === 6) {
    const normalized = address.toLowerCase().replace(/^\[|\]$/g, "");
    const mapped = normalized.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
    if (mapped) return isPublicIp(mapped);
    return !(
      normalized === "::" ||
      normalized === "::1" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      /^fe[89ab]/.test(normalized) ||
      normalized.startsWith("ff") ||
      normalized.startsWith("2001:db8")
    );
  }
  return false;
}

function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export class UrlPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlPolicyError";
  }
}

type DnsCacheEntry = { expiresAt: number; addresses: string[] };

export class UrlPolicy {
  readonly #allowDomains: string[];
  readonly #dnsCache = new Map<string, DnsCacheEntry>();

  constructor(allowDomains: string[] = []) {
    this.#allowDomains = [...new Set(allowDomains.map((domain) => domain.toLowerCase().replace(/^\./, "")))];
  }

  checkUrl(rawUrl: string, enforceAllowList = true): URL {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new UrlPolicyError("The URL is not valid.");
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new UrlPolicyError("Only HTTP and HTTPS URLs are allowed.");
    }
    if (url.username || url.password) {
      throw new UrlPolicyError("URLs containing credentials are blocked.");
    }

    const hostname = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
    if (
      hostname === "localhost" ||
      blockedHostSuffixes.some((suffix) => hostname.endsWith(suffix)) ||
      (isIP(hostname) > 0 && !isPublicIp(hostname))
    ) {
      throw new UrlPolicyError("Local, private, and reserved network destinations are blocked.");
    }
    if (
      enforceAllowList &&
      this.#allowDomains.length > 0 &&
      !this.#allowDomains.some((domain) => hostMatchesDomain(hostname, domain))
    ) {
      throw new UrlPolicyError(`Domain ${hostname} is outside this task's allowlist.`);
    }
    return url;
  }

  async assertPublicUrl(rawUrl: string, enforceAllowList = true): Promise<URL> {
    const url = this.checkUrl(rawUrl, enforceAllowList);
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (isIP(hostname) > 0) return url;

    const now = Date.now();
    const cached = this.#dnsCache.get(hostname);
    let addresses: string[];
    if (cached && cached.expiresAt > now) {
      addresses = cached.addresses;
    } else {
      try {
        const records = await lookup(hostname, { all: true, verbatim: true });
        addresses = records.map((record) => record.address);
      } catch {
        throw new UrlPolicyError(`DNS resolution failed for ${hostname}.`);
      }
      this.#dnsCache.set(hostname, { addresses, expiresAt: now + 30_000 });
    }

    if (addresses.length === 0 || addresses.some((address) => !isPublicIp(address))) {
      throw new UrlPolicyError("The destination resolves to a local, private, or reserved address.");
    }
    return url;
  }
}
