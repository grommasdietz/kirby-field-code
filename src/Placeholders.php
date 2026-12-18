<?php

namespace GrommasDietz\Code;

use Kirby\Toolkit\I18n;

/**
 * The placeholders that a field offers
 *
 * Each one is its label or an array:
 *
 * - `label`: text or key of a translation
 * - `required`: whether the code must have it
 * - `multiple`: whether it can be there more than once. By default, this
 *   is off for required ones and for lists
 * - `list`: whether it repeats, with `fields` for each entry
 * - `fields`: placeholders inside, for `{{ sender.name }}` or a section
 * - `hidden`: whether it has no button, only a suggestion
 */
final class Placeholders
{
    /**
     * @param array<string, array{label: string, required: bool, multiple: bool, list: bool, hidden: bool, type: 'date'|'text', fields: Placeholders}> $all
     */
    private function __construct(
        private readonly array $all
    ) {
    }

    public static function from(array $definitions): self
    {
        $all = [];

        foreach ($definitions as $name => $definition) {
            $definition = is_array($definition) === true && isset($definition['label']) === true ? $definition : ['label' => $definition];
            $required   = ($definition['required'] ?? false) === true;
            $list       = ($definition['list'] ?? false) === true;
            $label      = $definition['label'] ?? $name;

            $all[(string)$name] = [
                'label'    => (string)I18n::translate($label, is_string($label) === true ? $label : (string)$name),
                'required' => $required,
                'multiple' => (bool)($definition['multiple'] ?? ($required === false && $list === false)),
                'list'     => $list,
                'hidden'   => ($definition['hidden'] ?? false) === true,
                // `date` for a value that takes the formats of a date
                'type'     => ($definition['type'] ?? null) === 'date' ? 'date' : 'text',
                'fields'   => self::from($definition['fields'] ?? []),
            ];
        }

        return new self($all);
    }

    /**
     * Why the code cannot be saved. A placeholder in a snippet counts where
     * the code has this snippet.
     *
     * @param array<string, string> $snippets
     * @return list<string>
     */
    public function errors(string $code, array $snippets = []): array
    {
        if ($this->all === []) {
            return [];
        }

        $template = new Template($code);
        $counts   = [];
        $unknown  = [];
        $formats  = [];

        $this->inspect($template->nodes, [], [], $snippets, $counts, $unknown, $formats);

        $missing  = array_filter($this->all, static fn (array $item, string $name): bool => $item['required'] && isset($counts[$name]) === false, ARRAY_FILTER_USE_BOTH);
        $repeated = array_filter($this->all, static fn (array $item, string $name): bool => $item['multiple'] === false && ($counts[$name] ?? 0) > 1, ARRAY_FILTER_USE_BOTH);

        return array_values(array_filter([
            self::message('missing', array_column($missing, 'label')),
            self::message('repeated', array_column($repeated, 'label')),
            self::message('unknown', $unknown),
            self::message('filters', $formats),
            self::message('unbalanced', $template->unbalanced),
        ]));
    }

    /**
     * For the code of a snippet, which can be used anywhere: none is
     * required or only once, and the fields of lists are known as well
     */
    public function forSnippets(): self
    {
        $loose  = ['required' => false, 'multiple' => true];
        $all    = [];
        $fields = [];

        foreach ($this->all as $name => $item) {
            $all[$name] = array_replace($item, $loose);

            foreach ($item['list'] === true ? $item['fields']->all : [] as $field => $definition) {
                $fields[$field] ??= array_replace($definition, $loose);
            }
        }

        return new self(array_replace($fields, $all));
    }

    /**
     * Values that print each placeholder as it is written, for a preview
     * of the code: a list has one entry, and fields are shown in it
     *
     * @return array<string, mixed>
     */
    public function asWritten(): array
    {
        $values = [];

        foreach ($this->all as $name => $item) {
            $fields        = $item['fields']->asWritten();
            $values[$name] = match (true) {
                $fields === []         => new AsWritten(),
                $item['list'] === true => [$fields],
                default                => $fields,
            };
        }

        return $values;
    }

    /**
     * For the Panel, in the order of the definition
     *
     * @return list<array<string, mixed>>
     */
    public function toArray(): array
    {
        return array_map(
            static fn (string $name, array $item): array => array_replace($item, ['name' => $name, 'fields' => $item['fields']->toArray()]),
            array_keys($this->all),
            $this->all
        );
    }

    /**
     * Counts the placeholders and collects the names that do not exist. One
     * inside its own section counts once, as both belong together.
     *
     * @param list<string|Tag> $nodes
     * @param list<Placeholders> $inner Placeholders of the sections around the nodes
     * @param list<string> $sections Names of these sections
     * @param array<string, string> $snippets
     * @param array<string, int> $counts
     * @param list<string> $unknown
     * @param list<string> $formats Formats that do not exist
     */
    private function inspect(array $nodes, array $inner, array $sections, array $snippets, array &$counts, array &$unknown, array &$formats): void
    {
        foreach ($nodes as $node) {
            if (is_string($node) === true) {
                continue;
            }

            foreach ($node->filters as [$filter]) {
                if (in_array($filter, Filters::names(), true) === false) {
                    $formats[] = $filter;
                }
            }

            if ($node->sign === '>') {
                $snippet = $snippets[$node->name] ?? null;

                if ($snippet === null) {
                    $unknown[] = $node->name;
                    continue;
                }

                $this->inspect((new Template($snippet))->nodes, $inner, $sections, array_diff_key($snippets, [$node->name => true]), $counts, $unknown, $formats);
                continue;
            }

            [$definition, $isInner] = $this->find($node->name, $inner);

            if ($definition === null) {
                $unknown[] = $node->name;
            }

            $name = explode('.', $node->name)[0];

            if ($definition !== null && $isInner === false && $node->sign !== '^' && in_array($name, $sections, true) === false) {
                $counts[$name] = ($counts[$name] ?? 0) + 1;
            }

            // one with fields prints its snippet with the values around it, where it counts once
            $snippet = $node->sign === '' && $definition !== null && $definition['fields']->all !== [] ? $snippets[$node->name] ?? null : null;

            if ($snippet !== null) {
                $this->inspect((new Template($snippet))->nodes, $inner, [...$sections, $name], array_diff_key($snippets, [$node->name => true]), $counts, $unknown, $formats);
                continue;
            }

            $this->inspect(
                $node->nodes,
                [...$inner, ...($definition !== null ? [$definition['fields']] : [])],
                [...$sections, ...($isInner === false ? [$name] : [])],
                $snippets,
                $counts,
                $unknown,
                $formats
            );
        }
    }

    /**
     * Looks for a name from the innermost section outwards
     *
     * @param list<Placeholders> $inner
     * @return array{array{label: string, required: bool, multiple: bool, list: bool, hidden: bool, type: 'date'|'text', fields: Placeholders}|null, bool}
     */
    private function find(string $name, array $inner): array
    {
        $keys = explode('.', $name);

        foreach ([...array_reverse($inner), $this] as $index => $placeholders) {
            $definition = $placeholders->all[$keys[0]] ?? null;

            if ($definition === null) {
                continue;
            }

            foreach (array_slice($keys, 1) as $key) {
                $definition = $definition === null || $definition['list'] === true ? null : $definition['fields']->all[$key] ?? null;
            }

            return [$definition, $index < count($inner)];
        }

        return [null, false];
    }

    /**
     * @param array<array-key, string> $names
     */
    private static function message(string $type, array $names): string|null
    {
        return $names !== [] ? I18n::template('grommasdietz.code.' . $type, null, ['names' => implode(', ', array_unique($names))]) : null;
    }
}
