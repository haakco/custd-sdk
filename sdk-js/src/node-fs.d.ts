declare module "node:fs" {
  export const constants: { O_CREAT: number; O_NONBLOCK: number; O_RDWR: number };
  export function closeSync(file: number): void;
  export function existsSync(path: string): boolean;
  export function existsSync(path: URL): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean; mode?: number }): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function openSync(path: string, flags: number, mode: number): number;
  export function readFileSync(path: URL): Buffer;
  export function readFileSync(path: URL, encoding: string): string;
  export function readFileSync(path: string, encoding: string): string;
  export function readFileSync(path: string): Buffer;
  export function renameSync(oldPath: string, newPath: string): void;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
  export function symlinkSync(target: string, path: string): void;
  export function unlinkSync(path: string): void;
  export function writeFileSync(path: string, data: string | Uint8Array, options?: { mode?: number }): void;
}

declare module "node:async_hooks" {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined;
    run<R>(store: T, callback: () => R): R;
  }
}

declare module "node:buffer" {
  export const Buffer: {
    byteLength(text: string): number;
    from(text: string, encoding?: "utf8" | "base64"): { toString(encoding?: "utf8" | "base64"): string };
  };
}

declare module "node:os" {
  export function homedir(): string;
  export function tmpdir(): string;
}

declare module "node:process" {
  const process: { platform: string; execPath: string };
  export default process;
}

declare module "node:child_process" {
  export interface ChildProcess {
    stdout: { once(event: "data", listener: (data: Uint8Array) => void): void };
    kill(signal: string): boolean;
    once(event: "error", listener: (error: Error) => void): void;
    once(event: "exit", listener: (code: number | null) => void): void;
  }
  export function spawn(
    command: string,
    args: string[],
    options: { stdio: ("ignore" | "pipe" | "inherit" | number)[] },
  ): ChildProcess;
}

declare module "node:path" {
  export function basename(path: string): string;
  export function dirname(path: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:crypto" {
  export interface KeyObject {
    export(options: { format: "jwk" }): Record<string, unknown>;
  }
  export function createHash(algorithm: string): {
    update(data: string | Uint8Array): {
      digest(encoding: "hex" | "base64" | "base64url"): string;
      digest(): Uint8Array;
    };
  };
  export interface Hmac {
    update(data: string | Uint8Array): Hmac;
    digest(encoding: "hex"): string;
  }
  export function createHmac(algorithm: string, key: string): Hmac;
  export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
  export function createPublicKey(key: { key: Record<string, unknown>; format: "jwk" }): KeyObject;
  export function generateKeyPairSync(
    type: "rsa",
    options: { modulusLength: number; publicExponent?: number },
  ): { publicKey: KeyObject; privateKey: KeyObject };
  export function randomBytes(size: number): Uint8Array & { toString(encoding: string): string };
  export function sign(
    algorithm: string,
    data: Uint8Array,
    key: KeyObject,
  ): Uint8Array & { toString(encoding: string): string };
  /** Ed25519 takes no separate digest algorithm. */
  export function verify(algorithm: string | null, data: Uint8Array, key: KeyObject, signature: Uint8Array): boolean;
}

declare module "node:net" {
  export function isIP(input: string): number;
  export class BlockList {
    addSubnet(network: string, prefix: number, type: "ipv4" | "ipv6"): void;
    check(address: string, type: "ipv4" | "ipv6"): boolean;
  }

  export interface AddressInfo {
    address: string;
    family: string;
    port: number;
  }
}

declare module "node:http" {
  import type { AddressInfo } from "node:net";

  export interface IncomingMessage {
    url?: string;
    method?: string;
    headers: Record<string, string | string[] | undefined>;
  }

  export interface ServerResponse {
    statusCode: number;
    once(event: string, listener: () => void): ServerResponse;
    writeHead(statusCode: number, headers?: Record<string, string>): ServerResponse;
    end(body?: string): void;
  }

  export interface Server {
    listen(port: number, hostname: string, callback: () => void): void;
    once(event: string, listener: (...args: unknown[]) => void): void;
    close(callback?: () => void): void;
    address(): AddressInfo | string | null;
  }

  export function createServer(handler: (request: IncomingMessage, response: ServerResponse) => void): Server;
}

declare module "node:zlib" {
  export function gzipSync(data: Uint8Array, options?: { mtime?: number }): Uint8Array;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
