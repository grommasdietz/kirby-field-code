<?php

declare(strict_types = 1);

namespace GrommasDietz\Code\Tests\Unit;

use PHPUnit\Framework\TestCase;
use RuntimeException;

final class PlaygroundSecretsTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/kirby-playground-secrets-' . bin2hex(random_bytes(8));
        mkdir($this->root . '/tools', 0700, true);
        copy(dirname(__DIR__, 2) . '/tools/playground-secrets.php', $this->root . '/tools/playground-secrets.php');
    }

    protected function tearDown(): void
    {
        $path = $this->root . '/.env';
        if (is_file($path)) {
            unlink($path);
        }
        unlink($this->root . '/tools/playground-secrets.php');
        rmdir($this->root . '/tools');
        rmdir($this->root);
    }

    public function testGeneratesIndependentSecretsAndKeepsThemStable(): void
    {
        $secrets = require $this->root . '/tools/playground-secrets.php';
        $path = $this->root . '/.env';
        $contents = file_get_contents($path);

        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $secrets['content.salt']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $secrets['cookie.key']);
        self::assertNotSame($secrets['content.salt'], $secrets['cookie.key']);
        self::assertSame(0600, fileperms($path) & 0777);
        self::assertSame($secrets, require $this->root . '/tools/playground-secrets.php');
        self::assertSame($contents, file_get_contents($path));
    }

    public function testFillsOnlyMissingValues(): void
    {
        $path = $this->root . '/.env';
        $salt = str_repeat('existing-salt-', 5);
        $prefix = "# Keep this comment\nOTHER_SETTING=keep\nKIRBY_CONTENT_SALT='" . $salt . "' # keep this too\n";
        file_put_contents($path, $prefix);

        $secrets = require $this->root . '/tools/playground-secrets.php';

        self::assertSame($salt, $secrets['content.salt']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $secrets['cookie.key']);
        self::assertStringStartsWith($prefix, file_get_contents($path));
        self::assertCount(2, $secrets);
    }

    public function testDoesNotReplaceMalformedExistingSecrets(): void
    {
        $path = $this->root . '/.env';
        $contents = 'KIRBY_CONTENT_SALT="unclosed';
        file_put_contents($path, $contents);

        try {
            require $this->root . '/tools/playground-secrets.php';
            self::fail('Malformed secrets must not be silently replaced.');
        } catch (RuntimeException) {
            self::assertSame($contents, file_get_contents($path));
        }
    }

    public function testRejectsInvalidExistingValuesWithoutChangingTheFile(): void
    {
        $path = $this->root . '/.env';
        $contents = "KIRBY_CONTENT_SALT=short\n";
        file_put_contents($path, $contents);

        try {
            require $this->root . '/tools/playground-secrets.php';
            self::fail('Invalid secrets must not be silently replaced.');
        } catch (RuntimeException) {
            self::assertSame($contents, file_get_contents($path));
        }
    }

    public function testFillsBlankValuesAndPreservesCommentsAndLineEndings(): void
    {
        $path = $this->root . '/.env';
        $key = str_repeat('a', 64);
        file_put_contents($path, 'export KIRBY_COOKIE_KEY=' . $key . "\r\nKIRBY_CONTENT_SALT=\"\" # keep\r\n");

        $secrets = require $this->root . '/tools/playground-secrets.php';

        self::assertSame($key, $secrets['cookie.key']);
        self::assertSame(
            'export KIRBY_COOKIE_KEY=' . $key . "\r\nKIRBY_CONTENT_SALT=\"" . $secrets['content.salt'] . "\" # keep\r\n",
            file_get_contents($path),
        );
    }

    public function testRejectsDuplicateAssignmentsWithoutChangingTheFile(): void
    {
        $path = $this->root . '/.env';
        $contents = 'KIRBY_CONTENT_SALT=' . str_repeat('a', 64) . "\nKIRBY_CONTENT_SALT=" . str_repeat('b', 64) . "\n";
        file_put_contents($path, $contents);

        try {
            require $this->root . '/tools/playground-secrets.php';
            self::fail('Duplicate assignments must not be silently accepted.');
        } catch (RuntimeException) {
            self::assertSame($contents, file_get_contents($path));
        }
    }

    public function testEnvironmentValuesTakePrecedenceWithoutBeingSaved(): void
    {
        $previous = $_ENV;
        $_ENV['KIRBY_CONTENT_SALT'] = str_repeat('salt', 16);
        $_ENV['KIRBY_COOKIE_KEY'] = str_repeat('cookie', 12);

        try {
            $secrets = require $this->root . '/tools/playground-secrets.php';

            self::assertSame($_ENV['KIRBY_CONTENT_SALT'], $secrets['content.salt']);
            self::assertSame($_ENV['KIRBY_COOKIE_KEY'], $secrets['cookie.key']);
            self::assertSame('', file_get_contents($this->root . '/.env'));
        } finally {
            $_ENV = $previous;
        }
    }
}
