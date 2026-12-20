<?php

declare(strict_types=1);

/**
 * Plugins folder of the checks, outside the checkout: the checkout itself, the
 * plugins it works with, which Composer installs into `site/plugins` as
 * development dependencies, and the test plugins in `tests/Fixtures/plugins`.
 * The links are removed when the checks end.
 */
return (static function (): string {
    $project = dirname(__DIR__, 2);
    $composer = json_decode((string) file_get_contents($project . '/composer.json'), true);
    $name = explode('/', (string) $composer['name'])[1];
    $root = sys_get_temp_dir() . '/' . $name . '-plugins-' . bin2hex(random_bytes(6));

    mkdir($root, 0777, true);
    symlink($project, $root . '/' . $name);

    $others = [
        ...(glob($project . '/site/plugins/*', GLOB_ONLYDIR) ?: []),
        ...(glob($project . '/tests/Fixtures/plugins/*', GLOB_ONLYDIR) ?: []),
    ];

    foreach ($others as $plugin) {
        symlink($plugin, $root . '/' . basename($plugin));
    }

    register_shutdown_function(static function () use ($root): void {
        // only the links, never what they point to
        foreach (glob($root . '/*') ?: [] as $link) {
            unlink($link);
        }

        rmdir($root);
    });

    return $root;
})();
