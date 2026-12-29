<?php

declare(strict_types = 1);

/**
 * PHPUnit bootstrap for self-contained root tests.
 *
 * Root require-dev dependencies provide Kirby and all quality/test tooling.
 * The playground install is reserved for the runnable application and browser tests.
 */
$autoload = __DIR__ . '/../vendor/autoload.php';

if (!is_file($autoload)) {
    throw new RuntimeException(
        'Root Composer autoload not found. Run composer install.'
    );
}

require_once $autoload;

if (!class_exists('Kirby\\Filesystem\\Dir')) {
    throw new RuntimeException(
        'Kirby classes not found in root dependencies. Run composer install.'
    );
}

require_once __DIR__ . '/Support/TestEnvironment.php';
require_once __DIR__ . '/TestCase.php';
