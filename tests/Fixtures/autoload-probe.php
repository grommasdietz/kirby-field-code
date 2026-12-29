<?php

declare(strict_types = 1);

// Boot the playground through its own Composer autoloader and Kirby's plugin loader.
$root = dirname(__DIR__, 2);
require $root . '/playground/vendor/autoload.php';
$app = new Kirby\Cms\App(['roots' => [
    'index' => $root . '/playground',
    'config' => $root . '/tests/Fixtures/config',
]]);
$plugin = $app->plugin('grommasdietz/field-code');
if ($plugin?->root() !== realpath($root)) {
    throw new RuntimeException('The playground did not load the checkout as a plugin.');
}
$plugins = $root . '/playground/site/plugins';
foreach (new FilesystemIterator($plugins) as $entry) {
    if ($entry->isLink() && $entry->getRealPath() === $root) {
        throw new RuntimeException('A playground plugin directory links back to the checkout.');
    }
}
$own = realpath($root . '/vendor/autoload.php');
echo $own !== false && in_array($own, array_map('realpath', get_included_files()), true) ? 'loaded' : 'skipped';
