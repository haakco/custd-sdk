<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\DeclarationResponse;
use PHPUnit\Framework\TestCase;

/** A declaration read from Custd and sent back keeps every server setting. */
final class AppHostingDeclarationTest extends TestCase
{
    public function testDeclarationKeepsTheInstallCommand(): void
    {
        $contents = file_get_contents(__DIR__.'/../../contract-fixtures/api/examples/declareAppHosting.json');
        self::assertIsString($contents);
        $example = json_decode($contents, false, 512, JSON_THROW_ON_ERROR);

        $server = DeclarationResponse::fromPayload($example->maximal)->declaration->server;

        self::assertSame(['example'], $server->installCommand);
        self::assertSame(['example'], $server->serialise()['installCommand']);
    }
}
