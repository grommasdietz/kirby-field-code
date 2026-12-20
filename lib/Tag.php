<?php

namespace GrommasDietz\Code;

/**
 * A placeholder in a template, with everything inside if it is a section
 */
final readonly class Tag
{
    /**
     * @param string $sign `#` for a section, `^` for one without a value, `>` for a snippet, otherwise empty
     * @param list<string|Tag> $nodes
     * @param list<array{0: string, 1: string|null}> $filters Formats with their text in brackets, see `Filters`
     */
    public function __construct(
        public string $name,
        public string $sign = '',
        public array $nodes = [],
        public array $filters = []
    ) {
    }

    /**
     * The placeholder as it is written
     */
    public function source(): string
    {
        $filters = array_map(static fn (array $filter): string => ' | ' . $filter[0] . ($filter[1] !== null ? '("' . $filter[1] . '")' : ''), $this->filters);

        return '{{' . $this->sign . ' ' . $this->name . implode('', $filters) . ' }}';
    }
}
