declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function existsSync(path: URL): boolean;
  export function readFileSync(path: URL): Buffer;
  export function readFileSync(path: URL, encoding: string): string;
  export function readFileSync(path: string, encoding: string): string;
  export function readFileSync(path: string): Buffer;
}

declare module "node:path" {
  export function basename(path: string): string;
  export function dirname(path: string): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:crypto" {
  export function createHash(algorithm: string): {
    update(data: string | Uint8Array): {
      digest(encoding: "hex" | "base64" | "base64url"): string;
      digest(): Uint8Array;
    };
  };
  export function randomBytes(size: number): Uint8Array & { toString(encoding: string): string };
}

declare module "node:net" {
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
  }

  export interface ServerResponse {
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
