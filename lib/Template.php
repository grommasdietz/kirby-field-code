<?php

namespace GrommasDietz\Code;

use DateTimeInterface;

/**
 * Code with placeholders
 *
 * - `{{ name }}` prints a value, escaped unless it is a `Markup`. A list or
 *   a value with fields prints the snippet of its name, as a section: once
 *   for each entry, with the fields of this entry
 * - `{{# name }}…{{/ name }}` repeats for each entry of a list, or prints
 *   once if there is a value
 * - `{{^ name }}…{{/ name }}` prints if there is none
 * - `{{> name }}` prints a snippet, with the values that are there
 * - `{{ name | long }}` prints a value in a format, see `Filters`
 *
 * Inside a section, the values of its entry come first, then those around
 * it. `sender.name` reads a value inside another one. There are no other
 * expressions, so a template cannot reach anything but its values.
 *
 * A mistake never stops the output, as the preview shows it while it is
 * written. `Placeholders` finds them before the code is saved.
 */
final class Template
{
    private const string TAG = '/\{\{\s*([#^\/>]?)\s*([a-z][\w-]*(?:\.[\w-]+)*)((?:\s*\|\s*[a-z][\w-]*(?:\(\s*"[^"]*"\s*\))?)*)\s*\}\}/i';

    /**
     * A comment, another tag that is no element, or the name of an element
     * with its attributes
     */
    private const string ELEMENT = '/<!--.*?(?:-->|$)|<[!?\/][^>]*>?|<([a-z][^\s\/>]*)(?:[^>"\']|"[^"]*"|\'[^\']*\')*>?/is';

    /**
     * Elements with text that has no tags
     */
    private const array RAW = ['script', 'style', 'textarea', 'title'];

    /**
     * @var list<string|Tag>
     */
    public readonly array $nodes;

    /**
     * Names of the sections without a start or an end
     *
     * @var list<string>
     */
    public readonly array $unbalanced;

    public function __construct(string $source)
    {
        $tokens     = preg_split(self::TAG, $source, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [];
        $unbalanced = [];

        $this->nodes      = self::parse($tokens, $unbalanced);
        $this->unbalanced = $unbalanced;
    }

    /**
     * @param array<string, mixed> $values
     * @param array<string, string> $snippets Code by its name. One with the name of a list prints each of its entries.
     */
    public function render(array $values, array $snippets = []): string
    {
        return self::print($this->nodes, [$values], $snippets);
    }

    /**
     * Gives each element of HTML its place in the code, `data-code="name:3"`
     * for the fourth one of a snippet, `data-code=":3"` without a name. The
     * field finds them in the preview this way, see “Preview” in `docs/usage/index.md`.
     * `elements.js` reads the code with the same rules.
     */
    public static function mark(string $code, string $name = ''): string
    {
        $output = '';
        $copied = 0;
        $offset = 0;
        $index  = 0;

        while (preg_match(self::ELEMENT, $code, $match, PREG_OFFSET_CAPTURE, $offset) === 1) {
            $offset = $match[0][1] + strlen($match[0][0]);
            $tag    = $match[1][0] ?? '';

            if ($tag === '') {
                continue;
            }

            $end     = $match[1][1] + strlen($tag);
            $output .= substr($code, $copied, $end - $copied) . ' data-code="' . esc($name, 'attr') . ':' . $index++ . '"';
            $copied  = $end;

            // the text inside is no HTML
            if (in_array(strtolower($tag), self::RAW, true) === true) {
                $close  = stripos($code, '</' . $tag, $offset);
                $offset = $close !== false ? $close : strlen($code);
            }
        }

        return $output . substr($code, $copied);
    }

    /**
     * The tokens are a text, then the sign, name and formats of a tag, and so on
     *
     * @param list<string> $tokens
     * @param list<string> $unbalanced
     * @return list<string|Tag>
     */
    private static function parse(array &$tokens, array &$unbalanced, string|null $section = null): array
    {
        $nodes = [];

        while ($tokens !== []) {
            $nodes[] = array_shift($tokens);

            if ($tokens === []) {
                break;
            }

            $sign    = array_shift($tokens);
            $name    = (string)array_shift($tokens);
            $filters = Filters::parse((string)array_shift($tokens));

            if ($sign !== '/') {
                $nodes[] = new Tag($name, $sign, in_array($sign, ['#', '^'], true) === true ? self::parse($tokens, $unbalanced, $name) : [], $filters);
                continue;
            }

            if ($name === $section) {
                return $nodes;
            }

            $unbalanced[] = $name;
        }

        if ($section !== null) {
            $unbalanced[] = $section;
        }

        return $nodes;
    }

    /**
     * @param list<string|Tag> $nodes
     * @param non-empty-list<array<array-key, mixed>> $scopes The innermost one is the last
     * @param array<string, string> $snippets
     */
    private static function print(array $nodes, array $scopes, array $snippets): string
    {
        $output = '';

        foreach ($nodes as $node) {
            $output .= match (true) {
                is_string($node)    => $node,
                $node->sign === ''  => self::value($node, $scopes, $snippets),
                $node->sign === '>' => self::snippet($node, $scopes, $snippets),
                default             => self::section($node, $scopes, $snippets),
            };
        }

        return $output;
    }

    /**
     * An unknown name stays as it is written, so that it is seen
     *
     * @param non-empty-list<array<array-key, mixed>> $scopes
     * @param array<string, string> $snippets
     */
    private static function value(Tag $tag, array $scopes, array $snippets): string
    {
        $value = self::find($tag->name, $scopes, $tag);
        $value = $value !== $tag && $value instanceof AsWritten === false ? Filters::apply($value, $tag->filters) : $value;

        return match (true) {
            $value === $tag                   => $tag->source(),
            $value instanceof AsWritten       => esc($tag->source()),
            $value instanceof Markup          => $value->html,
            $value instanceof DateTimeInterface => esc((string)Filters::date($value)),
            is_array($value)                  => self::entries($tag, $value, $scopes, $snippets),
            is_scalar($value) && is_bool($value) === false => nl2br(esc((string)$value), false),
            default => '',
        };
    }

    /**
     * The snippet of a list or a value with fields, for each of its entries
     *
     * @param array<array-key, mixed> $value
     * @param non-empty-list<array<array-key, mixed>> $scopes
     * @param array<string, string> $snippets
     */
    private static function entries(Tag $tag, array $value, array $scopes, array $snippets): string
    {
        $code = $snippets[$tag->name] ?? null;

        // one that names itself must not repeat without end
        return $code !== null
            ? self::each(self::listOf($value), (new self($code))->nodes, $scopes, array_diff_key($snippets, [$tag->name => true]))
            : '';
    }

    /**
     * @param non-empty-list<array<array-key, mixed>> $scopes
     * @param array<string, string> $snippets
     */
    private static function snippet(Tag $tag, array $scopes, array $snippets): string
    {
        $code = $snippets[$tag->name] ?? null;

        // one that names itself must not repeat without end
        return $code !== null
            ? self::print((new self($code))->nodes, $scopes, array_diff_key($snippets, [$tag->name => true]))
            : $tag->source();
    }

    /**
     * @param non-empty-list<array<array-key, mixed>> $scopes
     * @param array<string, string> $snippets
     */
    private static function section(Tag $tag, array $scopes, array $snippets): string
    {
        $entries = self::listOf(self::find($tag->name, $scopes));

        if ($tag->sign === '^') {
            return $entries === [] ? self::print($tag->nodes, $scopes, $snippets) : '';
        }

        return self::each($entries, $tag->nodes, $scopes, $snippets);
    }

    /**
     * The entries of a value: those of a list, one for another value, none
     * for an empty one
     *
     * @return list<mixed>
     */
    private static function listOf(mixed $value): array
    {
        return match (true) {
            in_array($value, [null, false, '', []], true) => [],
            is_array($value) === false                    => [[]],
            array_is_list($value) === true                => $value,
            default                                       => [$value],
        };
    }

    /**
     * Prints the nodes for each entry, with its values first
     *
     * @param list<mixed> $entries
     * @param list<string|Tag> $nodes
     * @param non-empty-list<array<array-key, mixed>> $scopes
     * @param array<string, string> $snippets
     */
    private static function each(array $entries, array $nodes, array $scopes, array $snippets): string
    {
        return implode('', array_map(
            static fn (mixed $entry): string => self::print($nodes, [...$scopes, (array)$entry], $snippets),
            $entries
        ));
    }

    /**
     * @param non-empty-list<array<array-key, mixed>> $scopes
     */
    private static function find(string $name, array $scopes, mixed $fallback = null): mixed
    {
        $keys = explode('.', $name);

        foreach (array_reverse($scopes) as $value) {
            if (array_key_exists($keys[0], $value) === false) {
                continue;
            }

            foreach ($keys as $key) {
                if (is_array($value) === false || array_key_exists($key, $value) === false) {
                    return $fallback;
                }

                $value = $value[$key];
            }

            return $value;
        }

        return $fallback;
    }
}
