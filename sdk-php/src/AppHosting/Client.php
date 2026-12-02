<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * A project environment's server-side app: its declaration (an app server built from a GitHub repository, with an
 * optional PostgreSQL database and private bucket), deploys, removal, read-back and the Custd GitHub App connection.
 */
final class Client
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** List the company's project environments that have an app. */
    public function listEnvironments(string $companySlug): EnvironmentList
    {
        $company = trim($companySlug);
        if ($company === '') {
            throw new \InvalidArgumentException('custd: app hosting needs a company slug');
        }

        return EnvironmentList::fromPayload($this->http->object('GET', '/api/v1/app-hosting/companies/'.rawurlencode($company).'/environments'));
    }

    /** Record the declaration; an identical declaration returns its existing revision. */
    public function declare(Environment $environment, Declaration $declaration): DeclarationResponse
    {
        return DeclarationResponse::fromPayload($this->http->object('PUT', $environment->path().'/declaration', [], $declaration->serialise()));
    }

    /** Read the environment's latest declaration revision. */
    public function getDeclaration(Environment $environment): DeclarationResponse
    {
        return DeclarationResponse::fromPayload($this->http->object('GET', $environment->path().'/declaration'));
    }

    /**
     * Write the value of a secret the latest declaration names. The value goes to the app's secret store and no call
     * returns it. Accepted once the app's status is secrets_required or it runs its latest declaration.
     */
    public function setSecret(Environment $environment, string $name, string $value): void
    {
        $secret = trim($name);
        if ($secret === '') {
            throw new \InvalidArgumentException('custd: app hosting secret needs a name');
        }
        $this->http->none('PUT', $environment->path().'/secrets/'.rawurlencode($secret), [], ['value' => $value]);
    }

    /**
     * Give the app's server a new Custd credential in its reserved CUSTD_* secrets; it is never returned. Calling it
     * again rotates the credential.
     */
    public function giveServerCredential(Environment $environment): void
    {
        $this->http->none('POST', $environment->path().'/server-credential');
    }

    /** Schedule a build of the selected repository's default branch. */
    public function deploy(Environment $environment): Status
    {
        return Status::fromPayload($this->http->object('POST', $environment->path().'/deploys'));
    }

    /** Schedule removal of the app server, database and bucket. */
    public function remove(Environment $environment): Status
    {
        return Status::fromPayload($this->http->object('DELETE', $environment->path()));
    }

    public function status(Environment $environment): Status
    {
        return Status::fromPayload($this->http->object('GET', $environment->path().'/status'));
    }

    public function logs(Environment $environment): Logs
    {
        return Logs::fromPayload($this->http->object('GET', $environment->path().'/logs'));
    }

    public function resources(Environment $environment): ResourceStatus
    {
        return ResourceStatus::fromPayload($this->http->object('GET', $environment->path().'/resources'));
    }

    /** Read the company's GitHub installations and the repositories each showed. */
    public function gitHubConnection(Environment $environment): GitHubConnection
    {
        return GitHubConnection::fromPayload($this->http->object('GET', $environment->path().'/github'));
    }

    /** Start connecting GitHub; open the returned install URL in a browser. */
    public function connectGitHub(Environment $environment): GitHubConnect
    {
        return GitHubConnect::fromPayload($this->http->object('POST', $environment->path().'/github/connect'));
    }

    /** Finish a connection the same principal started, with what GitHub's redirect gave. */
    public function completeGitHub(Environment $environment, GitHubCallbackRequest $request): GitHubCallback
    {
        return GitHubCallback::fromPayload($this->http->object('POST', $environment->path().'/github/callback', [], $request->serialise()));
    }

    /** Read the environment's selected repository, if GitHub is connected. */
    public function repository(Environment $environment): SelectedRepository
    {
        return SelectedRepository::fromPayload($this->http->object('GET', $environment->path().'/github/repository'));
    }

    /** Select the environment's repository; a declaration names it by repositorySelectionUuid. */
    public function selectRepository(Environment $environment, GitHubRepositoryRequest $request): GitHubRepositorySelection
    {
        return GitHubRepositorySelection::fromPayload($this->http->object('POST', $environment->path().'/github/repository', [], $request->serialise()));
    }
}
