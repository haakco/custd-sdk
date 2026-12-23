/**
 * Calls that carry none of the client's own credentials: a hosted app's public discovery document, a
 * shared site report opened by its link token, the auth-domain inventory an external checker probes
 * with its monitoring key, and a published status page with its email subscriptions.
 */

import type { SiteReport } from "./admin-site-insights.js";
import type { SiteStatusPage } from "./admin-site-status-page.js";
import type { RequestOptions } from "./index.js";

/** Carries the external checker's monitoring key, its only credential. */
export const AUTH_DOMAIN_MONITORING_KEY_HEADER = "X-Custd-Auth-Domain-Monitoring-Key";

/**
 * A hosted app's browser sign-in registration. Pages use the authorization-code flow with PKCE and
 * send the access token to the app item routes as X-Custd-User-Token.
 */
export type AppDiscoverySignIn = {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  endSessionEndpoint: string;
  clientId: string;
  audience: string;
  redirectUri: string;
  postLogoutRedirectUri: string;
};

/** A hosted app's public /.well-known/custd.json: where its API is, its public Site key and what it can do. */
export type AppDiscoveryDocument = {
  apiBaseUrl: string;
  /** Where the app's own server answers; absent when the app has no server. */
  appServerUrl?: string;
  host: string;
  siteUuid: string;
  browserKey: string;
  environment: string;
  capabilities: string[];
  signIn?: AppDiscoverySignIn;
  identityMode: string;
  allowedOrigins: string[];
  pageViewSchemaVersion?: string;
};

/**
 * The realm hostnames the external checker probes. A host that leaves `hosts` without appearing in
 * `retiredHosts` was lost, not retired.
 */
export type AuthDomainMonitoringInventory = { hosts: string[]; pausedHosts: string[]; retiredHosts: string[] };

/** Issues a GET with no client credential, adding only the headers given. */
export type PublicReader = <T>(path: string, headers: Record<string, string>, options?: RequestOptions) => Promise<T>;

/** Posts a JSON body with no client credential; the path and body are the only authority. */
export type PublicWriter = (path: string, body: unknown, options?: RequestOptions) => Promise<void>;

/** Asks a public status page to email its updates to one address. */
export type SiteStatusSubscriptionRequest = { email: string };

/** The single-use token from a status page subscription email. */
export type SiteStatusSubscriptionToken = { token: string };

export class PublicReadClient {
  constructor(
    private readonly read: PublicReader,
    private readonly write: PublicWriter = () => Promise.reject(new Error("custd: public writes need a writer")),
  ) {}

  /** Reads a hosted app's public discovery document by host. A host that serves no app answers 404. */
  async appDiscovery(host: string, options?: RequestOptions): Promise<AppDiscoveryDocument> {
    const document = await this.read<
      AppDiscoveryDocument & { capabilities: string[] | null; allowedOrigins: string[] | null }
    >(`/app-hosts/${encodeURIComponent(host)}/discovery`, {}, options);
    return { ...document, capabilities: document.capabilities ?? [], allowedOrigins: document.allowedOrigins ?? [] };
  }

  /** Reads the site report a share link opens. The share token is the only authority. */
  sharedSiteReport(token: string, options?: RequestOptions): Promise<SiteReport> {
    if (token.trim() === "") return Promise.reject(new Error("custd: shared site report requires a share token"));
    return this.read(`/shared-site-reports/${encodeURIComponent(token)}`, {}, options);
  }

  /** Returns the realm hostnames the external checker may probe. */
  async authDomainMonitoringInventory(
    monitoringKey: string,
    options?: RequestOptions,
  ): Promise<AuthDomainMonitoringInventory> {
    if (monitoringKey.trim() === "") {
      return Promise.reject(new Error("custd: auth domain monitoring requires a monitoring key"));
    }
    const inventory = await this.read<{ [List in keyof AuthDomainMonitoringInventory]: string[] | null }>(
      "/auth-domain-monitoring/inventory",
      { [AUTH_DOMAIN_MONITORING_KEY_HEADER]: monitoringKey },
      options,
    );
    return {
      hosts: inventory.hosts ?? [],
      pausedHosts: inventory.pausedHosts ?? [],
      retiredHosts: inventory.retiredHosts ?? [],
    };
  }

  /** Reads a published status page by its public key. An unpublished key answers 404. */
  async statusPage(key: string, options?: RequestOptions): Promise<SiteStatusPage> {
    const page = await this.read<SiteStatusPage>(statusPagePath(key), {}, options);
    return { ...page, components: page.components ?? [], updates: page.updates ?? [] };
  }

  /**
   * Asks for a confirmation email. The server answers the same way for an unknown key, so success does
   * not prove the page exists.
   */
  async subscribeToStatusPage(
    key: string,
    request: SiteStatusSubscriptionRequest,
    options?: RequestOptions,
  ): Promise<void> {
    return this.write(`${statusPagePath(key)}/subscribe`, request, options);
  }

  /** Confirms a subscription with the emailed token. */
  async confirmStatusPageSubscription(
    key: string,
    token: SiteStatusSubscriptionToken,
    options?: RequestOptions,
  ): Promise<void> {
    return this.write(`${statusPagePath(key)}/confirm-subscription`, token, options);
  }

  /** Ends a subscription with the emailed token. */
  async unsubscribeFromStatusPage(
    key: string,
    token: SiteStatusSubscriptionToken,
    options?: RequestOptions,
  ): Promise<void> {
    return this.write(`${statusPagePath(key)}/unsubscribe`, token, options);
  }
}

function statusPagePath(key: string): string {
  if (key.trim() === "") throw new Error("custd: public status page requires its key");
  return `/public-status-pages/${encodeURIComponent(key)}`;
}
