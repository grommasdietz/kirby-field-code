<?php

use GrommasDietz\Code\Field\CodeField;
use Kirby\Cms\App;

load([
    'GrommasDietz\\Code\\AsWritten'        => 'src/AsWritten.php',
    'GrommasDietz\\Code\\Field\\CodeField' => 'src/Field/CodeField.php',
    'GrommasDietz\\Code\\Filters'          => 'src/Filters.php',
    'GrommasDietz\\Code\\Markup'           => 'src/Markup.php',
    'GrommasDietz\\Code\\Placeholders'     => 'src/Placeholders.php',
    'GrommasDietz\\Code\\Tag'              => 'src/Tag.php',
    'GrommasDietz\\Code\\Template'         => 'src/Template.php',
    'GrommasDietz\\Code\\Theme'            => 'src/Theme.php',
], __DIR__);

App::plugin(
    name: 'grommasdietz/code',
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
