<?php

namespace GrommasDietz\Code;

use Kirby\Exception\InvalidArgumentException;

/**
 * Colors of the editor, from the option `grommasdietz.field-code.themes`
 *
 * A theme follows the light or dark mode of the Panel. `-light` or `-dark`
 * after its name fixes one, e.g. `github-dark`. `auto`, `light` and `dark`
 * alone are the modes of the default theme.
 */
final class Theme
{
    private const array MODES = ['auto', 'light', 'dark'];

    /**
     * @param array<string, array<string, mixed>> $themes
     * @return array{mode: string, colors: array<string, string>}
     */
    public static function resolve(string $name, array $themes, string $default = 'kirby'): array
    {
        $mode = null;

        if (in_array($name, self::MODES, true) === true) {
            [$name, $mode] = [$default, $name];
        } elseif (isset($themes[$name]) === false && preg_match('/^(.+)-(light|dark)$/', $name, $match) === 1) {
            [, $name, $mode] = $match;
        }

        if (isset($themes[$name]) === false) {
            throw new InvalidArgumentException(message: 'The theme "' . $name . '" does not exist in grommasdietz.field-code.themes');
        }

        $theme  = [...$themes['kirby'] ?? [], ...$themes[$name]];
        $mode ??= $theme['mode'] ?? 'auto';
        unset($theme['mode']);

        return [
            'mode'   => in_array($mode, self::MODES, true) === true ? $mode : 'auto',
            'colors' => array_map(self::color(...), $theme),
        ];
    }

    private static function color(mixed $color): string
    {
        return is_array($color) === true && count($color) === 2
            ? 'light-dark(' . implode(', ', $color) . ')'
            : implode('', (array)$color);
    }
}
