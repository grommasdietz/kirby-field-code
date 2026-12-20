<?php

use GrommasDietz\Code\Field\CodeField;
use Kirby\Cms\App;

// Composer installations and the development playground already autoload the plugin and
// its dependencies. Only a manual installation loads the plugin's own vendor folder, so the development
// packages of a checkout never replace the site's.
if (!class_exists(\GrommasDietz\Code\AsWritten::class)) {
    $autoload = __DIR__ . '/vendor/autoload.php';

    if (is_file($autoload)) {
        require_once $autoload;
    } else {
        spl_autoload_register(static function (string $class): void {
            $prefix = 'GrommasDietz\\Code\\';

            if (!str_starts_with($class, $prefix)) {
                return;
            }

            $relative = substr($class, strlen($prefix));
            $file = __DIR__ . '/lib/' . str_replace('\\', '/', $relative) . '.php';

            if (is_file($file)) {
                require_once $file;
            }
        });
    }
}

App::plugin(
    name: 'grommasdietz/field-code',
    extends: [
        'fields' => [
            'code' => CodeField::class,
        ],
        'options' => [
            // formats after a pipe, see `Filters`
            'filters' => [],
            'theme'   => 'kirby',
            'themes'  => require __DIR__ . '/options/themes.php',
        ],
        'translations' => [
            'de' => require __DIR__ . '/translations/de.php',
            'en' => require __DIR__ . '/translations/en.php',
        ],
    ]
);
