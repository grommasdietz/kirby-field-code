<?php

// Colors of the editor: one for both modes, or a pair for light and dark.
// A missing color is the one of `kirby`. `mode` is `auto`, `light` or
// `dark`, for a theme that only has colors for one of them. Add themes of
// the project with the option `grommasdietz.field-code.themes`.
return [
    'kirby' => [
        'background'  => 'var(--input-color-back)',
        'text'        => ['var(--color-black)', 'var(--color-gray-200)'],
        'gutter'      => ['var(--color-gray-500)', 'var(--color-gray-600)'],
        'comment'     => ['var(--color-gray-600)', 'var(--color-gray-500)'],
        'punctuation' => ['var(--color-gray-600)', 'var(--color-gray-500)'],
        'tag'         => ['var(--color-red-700)', 'var(--color-red-400)'],
        'attribute'   => ['var(--color-orange-700)', 'var(--color-orange-400)'],
        'property'    => ['var(--color-blue-700)', 'var(--color-blue-400)'],
        'string'      => ['var(--color-green-700)', 'var(--color-green-400)'],
        'number'      => ['var(--color-orange-700)', 'var(--color-orange-400)'],
        'keyword'     => ['var(--color-purple-700)', 'var(--color-purple-400)'],
        'function'    => ['var(--color-blue-700)', 'var(--color-blue-400)'],
        'variable'    => ['var(--color-aqua-700)', 'var(--color-aqua-400)'],
        'placeholder' => ['var(--color-purple-800)', 'var(--color-purple-300)'],
        'error'       => ['var(--color-red-700)', 'var(--color-red-400)'],
    ],
    'github' => [
        'background'  => ['#ffffff', '#0d1117'],
        'text'        => ['#1f2328', '#e6edf3'],
        'gutter'      => ['#8c959f', '#6e7681'],
        'comment'     => ['#59636e', '#8b949e'],
        'punctuation' => ['#59636e', '#8b949e'],
        'tag'         => ['#116329', '#7ee787'],
        'attribute'   => ['#0550ae', '#79c0ff'],
        'property'    => ['#0550ae', '#79c0ff'],
        'string'      => ['#0a3069', '#a5d6ff'],
        'number'      => ['#0550ae', '#79c0ff'],
        'keyword'     => ['#cf222e', '#ff7b72'],
        'function'    => ['#8250df', '#d2a8ff'],
        'variable'    => ['#953800', '#ffa657'],
        'placeholder' => ['#8250df', '#d2a8ff'],
        'error'       => ['#cf222e', '#ff7b72'],
    ],
];
