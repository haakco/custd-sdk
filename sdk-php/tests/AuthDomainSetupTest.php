<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\AuthProject\AuthDomainBinding;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupState;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupStep;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupStepName;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupStepReason;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupStepState;
use HaakCo\Custd\Admin\AuthProject\AuthDomainSetupUsers;
use HaakCo\Custd\Admin\AuthProject\AuthProjectDomainStatus;
use HaakCo\Custd\Admin\AuthProject\MintAuthDomainRequest;
use HaakCo\Custd\Admin\AuthProject\ReleaseAuthDomainRequest;
use HaakCo\Custd\Admin\AuthProjectClient;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Problem;
use PHPUnit\Framework\TestCase;

/** AuthDomainSetupTest proves the first-time setup of a sign-in domain and the login address limit refusal decode. */
final class AuthDomainSetupTest extends TestCase
{
    private const FIXTURES = __DIR__ . '/../../contract-fixtures/';

    public function testAcceptedAddressWithoutASlotIsPendingWithTheStepThatWaits(): void
    {
        $binding = self::read('waitingForSlot');

        self::assertNull($binding->slotRef);
        self::assertSame(AuthProjectDomainStatus::PENDING, $binding->status);
        self::assertNotNull($binding->setup);
        self::assertSame(AuthDomainSetupState::IN_PROGRESS, $binding->setup->state);
        self::assertTrue($binding->setup->slow);
        self::assertNull($binding->setup->finishedAt);
        self::assertSame(
            [
                AuthDomainSetupStepName::DIRECTORY, AuthDomainSetupStepName::SERVICE,
                AuthDomainSetupStepName::ADDRESS, AuthDomainSetupStepName::LOGIN_PAGE,
            ],
            array_map(static fn (AuthDomainSetupStep $step): string => $step->name, $binding->setup->steps),
        );
        self::assertSame(AuthDomainSetupStepReason::CAPACITY_UNAVAILABLE, $binding->setup->steps[0]->reason);
        self::assertSame(AuthDomainSetupStepState::WAITING, $binding->setup->steps[1]->state);
        self::assertNull($binding->setup->steps[1]->reason);
        self::assertNull($binding->setup->steps[1]->startedAt);
    }

    public function testSetupEndsAsReadyOrAsFailedWithAReason(): void
    {
        $ready = self::read('ready')->setup;
        self::assertSame(AuthDomainSetupState::READY, $ready?->state);
        self::assertSame('2026-12-24T09:00:24Z', $ready->finishedAt);

        $failed = self::read('failed')->setup;
        self::assertSame(AuthDomainSetupState::FAILED, $failed?->state);
        self::assertSame(AuthDomainSetupStepState::FAILED, $failed->steps[2]->state);
        self::assertSame(AuthDomainSetupStepReason::DNS_RECORD_MISSING, $failed->steps[2]->reason);
    }

    public function testSetupTellsWhetherPeopleWereRestored(): void
    {
        $again = self::read('setUpAgain')->setup;
        self::assertSame(AuthDomainSetupUsers::RESTORED, $again?->users);
        self::assertSame(AuthDomainSetupStepReason::PREVIOUS_SERVICE_RESTORING, $again->steps[0]->reason);
        self::assertSame(AuthDomainSetupUsers::EMPTY, self::read('ready')->setup?->users);
        self::assertNull(self::read('waitingForSlot')->setup?->users);
        self::assertSame(AuthProjectDomainStatus::RETIRED, self::read('removed')->status);
    }

    public function testAddressWithoutSetupAndValuesANewerCustdAdds(): void
    {
        self::assertNull(self::read('withoutSetup')->setup);
        self::assertSame('added-later', self::read('addedLater')->setup?->steps[0]->state);
    }

    public function testLimitRefusalCarriesUsedAndLimit(): void
    {
        $client = self::client(409, (string) file_get_contents(self::FIXTURES . 'auth-domain-limit-reached-problem.json'));
        try {
            $client->adminAuthProjects()->mintEnvironmentAuthDomain('project-1', 'environment-1', new MintAuthDomainRequest('acme'));
            self::fail('accepted a refusal');
        } catch (AdminProblemException $error) {
            self::assertSame(409, $error->status);
            self::assertSame(AuthProjectClient::AUTH_DOMAIN_LIMIT_REACHED_CODE, $error->problem->code);
            self::assertSame('none', $error->problem->retryability);
            self::assertSame(12, $error->problem->used);
            self::assertSame(10, $error->problem->limit);
        }
    }

    public function testRefusalCarriesWhenAnAddressIsPossibleAgain(): void
    {
        $often = Problem::parse((string) file_get_contents(self::FIXTURES . 'auth-domain-set-up-too-often-problem.json'));
        self::assertSame(AuthProjectClient::AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE, $often?->code);
        self::assertSame('2026-12-31T09:30:00Z', $often->retryAt);
        self::assertNull($often->limit);
    }

    public function testRefusalSaysThatNothingChangedOnlyWhenThatIsCertain(): void
    {
        self::assertTrue(Problem::parse('{"title":"Unavailable","nothingChanged":true}')?->nothingChanged);
        self::assertFalse(Problem::parse('{"title":"Unavailable"}')?->nothingChanged);
    }

    public function testOtherRefusalsCarryNoCountsAndZeroIsACount(): void
    {
        $other = Problem::parse((string) file_get_contents(self::FIXTURES . 'machine-access-blocked-problem.json'));
        self::assertNotNull($other);
        self::assertNull($other->used);
        self::assertNull($other->retryAt);
        self::assertNull($other->limit);
        self::assertSame(0, Problem::parse('{"title":"Conflict","used":0,"limit":0}')?->limit);
    }

    public function testReleaseNamesTheAddressWithAllDigitsOrSendsNoBody(): void
    {
        $bindings = json_decode((string) file_get_contents(self::FIXTURES . 'auth-domain-setup.json'), false, flags: JSON_THROW_ON_ERROR);
        $bindings->removed->createdAt = '2026-12-24T01:02:03.456789Z';
        $answer = json_encode($bindings->removed, JSON_THROW_ON_ERROR);
        $bodies = [];
        $projects = (new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => static function (string $method, string $url, mixed $body) use (&$bodies, $answer): array {
                $bodies[] = $body;

                return ['status' => 200, 'body' => $answer];
            },
        ]))->adminAuthProjects();

        $current = $projects->releaseEnvironmentAuthDomain('project-1', 'environment-1');
        $projects->releaseEnvironmentAuthDomain('project-1', 'environment-1', new ReleaseAuthDomainRequest($current->createdAt));

        self::assertSame([null, ['createdAt' => '2026-12-24T01:02:03.456789Z']], $bodies);
    }

    private static function read(string $name): AuthDomainBinding
    {
        $bindings = json_decode((string) file_get_contents(self::FIXTURES . 'auth-domain-setup.json'), false, flags: JSON_THROW_ON_ERROR);

        return self::client(200, json_encode($bindings->{$name}, JSON_THROW_ON_ERROR))
            ->adminAuthProjects()->getEnvironmentAuthDomain('project-1', 'environment-1');
    }

    private static function client(int $status, string $body): CustdClient
    {
        return new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => static fn (): array => ['status' => $status, 'body' => $body],
        ]);
    }
}
