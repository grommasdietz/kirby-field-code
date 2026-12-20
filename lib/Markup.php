<?php

namespace GrommasDietz\Code;

/**
 * A value that is HTML already. Templates escape all others.
 */
final readonly class Markup
{
    public function __construct(
        public string $html
    ) {
    }
}
