<?php

declare(strict_types=1);

namespace GrommasDietz\Code\Tests\Integration;

use PHPUnit\Framework\TestCase;

final class AutoloadTest extends TestCase
{
    public function testThePlaygroundLoadsTheCheckoutWithItsOwnComposerAutoloader(): void
    {
        $root = dirname(__DIR__, 2);
        if (!is_file($root . '/playground/vendor/autoload.php')) {
            self::markTestSkipped('The playground dependencies are not installed.');
        }

        // Use a clean PHP process to see which Composer autoloader the playground actually loads.
        $process = proc_open([PHP_BINARY, dirname(__DIR__) . '/Fixtures/autoload-probe.php'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        self::assertIsResource($process);
        $output = (string) stream_get_contents($pipes[1]) . (string) stream_get_contents($pipes[2]);
        proc_close($process);

        self::assertSame('skipped', trim($output));
    }
}
