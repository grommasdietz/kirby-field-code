<?php

namespace GrommasDietz\Code;

use Closure;
use DateTimeImmutable;
use DateTimeInterface;
use IntlDateFormatter;
use Kirby\Cms\App;
use Kirby\Toolkit\I18n;
use Kirby\Toolkit\Str;
use Throwable;

/**
 * Formats of a value after a pipe, as in Twig or Liquid:
 * `{{ date | long }}` or `{{ date | date("d. MMMM y") }}`
 *
 * - `short`, `medium`, `long`, `full`: a date in the language of the
 *   document, such as 01.12.26, 01.12.2026, 1. Dezember 2026 and
 *   Dienstag, 1. Dezember 2026
 * - `date("…")`: a date with a pattern of ICU, as in `IntlDateFormatter`
 * - `upper`, `lower`: the text in capitals or small letters
 *
 * A date without a format is `medium`. The option `grommasdietz.field-code.filters`
 * adds more, each a function that gets the value and the text in the
 * brackets. Only these functions run, the code itself cannot call any.
 */
final class Filters
{
    public const array DATES = ['short' => IntlDateFormatter::SHORT, 'medium' => IntlDateFormatter::MEDIUM, 'long' => IntlDateFormatter::LONG, 'full' => IntlDateFormatter::FULL];

    /**
     * Names of all formats, also those of the config
     *
     * @return list<string>
     */
    public static function names(): array
    {
        return array_keys(self::all());
    }

    /**
     * Applies the formats in their order. An unknown one changes nothing,
     * `Placeholders` reports it.
     *
     * @param list<array{0: string, 1: string|null}> $filters
     */
    public static function apply(mixed $value, array $filters): mixed
    {
        $all = self::all();

        foreach ($filters as [$name, $argument]) {
            $value = isset($all[$name]) === true ? $all[$name]($value, $argument) : $value;
        }

        return $value;
    }

    /**
     * A date as text, `null` for anything that is no date
     */
    public static function date(mixed $value, string $format = 'medium'): string|null
    {
        $date = self::toDate($value);

        if ($date === null) {
            return null;
        }

        $style     = self::DATES[$format] ?? null;
        $formatter = new IntlDateFormatter(I18n::locale(), $style ?? IntlDateFormatter::NONE, IntlDateFormatter::NONE, $date->getTimezone(), null, $style === null ? $format : null);
        $text      = $formatter->format($date);

        return is_string($text) === true && $text !== '' ? $text : $date->format('Y-m-d');
    }

    /**
     * Reads the list of formats after the name of a tag, such as
     * `| long | date("y")`
     *
     * @return list<array{0: string, 1: string|null}>
     */
    public static function parse(string $source): array
    {
        preg_match_all('/\|\s*([a-z][\w-]*)\s*(?:\(\s*"([^"]*)"\s*\))?/i', $source, $matches, PREG_SET_ORDER);

        return array_map(static fn (array $match): array => [$match[1], isset($match[2]) === true ? $match[2] : null], $matches);
    }

    /**
     * @return array<string, Closure(mixed, string|null): mixed>
     */
    private static function all(): array
    {
        $dates = [];

        foreach (array_keys(self::DATES) as $style) {
            $dates[$style] = static fn (mixed $value): mixed => self::date($value, $style) ?? $value;
        }

        return [
            ...$dates,
            'date'  => static fn (mixed $value, string|null $pattern): mixed => self::date($value, $pattern ?? 'medium') ?? $value,
            'lower' => static fn (mixed $value): mixed => is_string($value) === true ? Str::lower($value) : $value,
            'upper' => static fn (mixed $value): mixed => is_string($value) === true ? Str::upper($value) : $value,
            ...array_filter((array)App::instance()->option('grommasdietz.field-code.filters', []), static fn (mixed $filter): bool => $filter instanceof Closure),
        ];
    }

    /**
     * A date, a timestamp or a text that starts with a day, such as an
     * example in YAML, which reads `2026-12-01` as a timestamp and
     * `"2026-12-01"` as text
     */
    public static function toDate(mixed $value): DateTimeInterface|null
    {
        try {
            return match (true) {
                $value instanceof DateTimeInterface                                    => $value,
                is_int($value)                                                         => new DateTimeImmutable('@' . $value),
                is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}\b/', $value) === 1 => new DateTimeImmutable($value),
                default                                                                => null,
            };
        } catch (Throwable) {
            return null;
        }
    }
}
