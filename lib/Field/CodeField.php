<?php

namespace GrommasDietz\Code\Field;

use GrommasDietz\Code\Filters;
use GrommasDietz\Code\Placeholders;
use GrommasDietz\Code\Theme;
use Kirby\Exception\InvalidArgumentException;
use Kirby\Form\Field\StringField;
use Kirby\Reflection\Attributes\Prop;

/**
 * A field for code, with the editor of CodeMirror
 */
class CodeField extends StringField
{
    public const array CHECKS    = ['email'];
    public const array LANGUAGES = ['html', 'css', 'js', 'json', 'php', 'yaml'];

    /**
     * Marks code that will not work where it is used: `email` for HTML and
     * CSS that mail apps do not support. It never keeps the code from being
     * saved.
     */
    #[Prop]
    protected string|null $check = null;

    /**
     * Name of a field in the same form whose class names are suggested:
     * one with CSS for HTML, or the other way round
     */
    #[Prop]
    protected string|null $classes = null;

    /**
     * Whether the snippets can be changed in the field, each inside the code
     * where it is used. The value then has the code and the snippets that
     * differ from those in `snippets`, see `decode()`.
     */
    #[Prop]
    protected bool $editSnippets = false;

    /**
     * Names of files to suggest, as a list or a query that returns one
     */
    #[Prop]
    protected array|string|null $files = null;

    /**
     * Query for the code that applies as long as the field is empty. The
     * field shows it, and takes it over to change it.
     */
    #[Prop]
    protected string|null $inherit = null;

    /**
     * Whether the elements under the pointer show in the preview of Kirby:
     * `true`, or a query for the name of the snippet that the code is. The
     * preview has to mark them, see `Template::mark()`.
     */
    #[Prop]
    protected bool|string|null $inspect = null;

    /**
     * Language of the code: `html`, `css`, `js`, `json`, `php` or `yaml`.
     * The code is only stored, never executed.
     */
    #[Prop]
    protected string $language = 'html';

    /**
     * Query for more code with class names to suggest, next to `classes`
     */
    #[Prop]
    protected string|null $library = null;

    /**
     * Whether the lines have numbers
     */
    #[Prop]
    protected bool $lineNumbers = true;

    /**
     * Placeholders above the code, as a list or a query that returns one,
     * see `Placeholders`
     */
    #[Prop]
    protected array|string|null $placeholders = null;

    /**
     * Height of an empty field: `small`, `medium`, `large` or `huge`
     */
    #[Prop]
    protected string|null $size = null;

    /**
     * Snippets for `{{> name }}`, as a list or a query that returns one. Each
     * is its code, or has `code` and a `label`. One with the name of a list
     * is the markup of each entry
     */
    #[Prop]
    protected array|string|null $snippets = null;

    /**
     * Colors of the editor: `auto`, `light`, `dark` or the name of a theme
     */
    #[Prop]
    protected string|null $theme = null;

    public function check(): string|null
    {
        if ($this->check !== null && in_array($this->check, self::CHECKS, true) === false) {
            throw new InvalidArgumentException(message: 'The check "' . $this->check . '" is not supported by the field "' . $this->name() . '"');
        }

        return $this->check;
    }

    public function classes(): string|null
    {
        return $this->classes !== null ? strtolower($this->classes) : null;
    }

    /**
     * The code and the changed snippets of a value, which can be JSON, an
     * array or code alone. An empty snippet follows the one in `snippets`,
     * one with a name that the code cannot use is left out.
     *
     * @return array{code: string, snippets: array<string, string>}
     */
    public static function decode(mixed $value): array
    {
        if (is_string($value) === true && str_starts_with($value, '{"') === true) {
            $value = json_decode($value, true) ?? $value;
        }

        $value    = is_array($value) === true ? $value : ['code' => (string)$value];
        $snippets = [];

        foreach ((array)($value['snippets'] ?? []) as $name => $code) {
            $code = self::lines((string)$code);

            // only names that the code can use, which are safe for files as well
            if (preg_match('/^[a-z][\w-]*$/i', (string)$name) === 1 && trim($code) !== '') {
                $snippets[(string)$name] = $code;
            }
        }

        ksort($snippets);

        return ['code' => self::lines((string)($value['code'] ?? '')), 'snippets' => $snippets];
    }

    /**
     * The value as it is stored: JSON, or nothing for an empty one
     */
    public static function encode(mixed $value): string
    {
        $value = self::decode($value);

        if ($value['code'] === '' && $value['snippets'] === []) {
            return '';
        }

        return json_encode(['code' => $value['code'], 'snippets' => (object)$value['snippets']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    public function definitions(): Placeholders
    {
        return Placeholders::from((array)$this->evaluate($this->placeholders));
    }

    /**
     * URL of the editor, which the Panel only loads for a code field
     */
    public function editorUrl(): string|null
    {
        return $this->kirby()->plugin('grommasdietz/field-code')?->asset('index.js')?->url();
    }

    public function editSnippets(): bool
    {
        return $this->editSnippets;
    }

    /**
     * @return list<string>
     */
    public function files(): array
    {
        return array_values((array)$this->evaluate($this->files));
    }

    /**
     * Keeps the code as it is, but with the line breaks of the editor
     */
    public function fill(mixed $value): static
    {
        return parent::fill($this->editSnippets === true ? self::encode($value) : self::lines((string)$value));
    }

    public function isEmpty(): bool
    {
        return $this->editSnippets === true ? $this->value === '' : parent::isEmpty();
    }

    public function inherit(): string|null
    {
        return $this->text($this->inherit);
    }

    /**
     * Name of the code in the preview, empty for code that is no snippet.
     * `null` without the option.
     */
    public function inspect(): string|null
    {
        return match (true) {
            $this->inspect === true   => '',
            is_string($this->inspect) => (string)$this->evaluate($this->inspect),
            default                   => null,
        };
    }

    public function language(): string
    {
        if (in_array($this->language, self::LANGUAGES, true) === false) {
            throw new InvalidArgumentException(message: 'The language "' . $this->language . '" is not supported by the field "' . $this->name() . '"');
        }

        return $this->language;
    }

    public function library(): string|null
    {
        return $this->text($this->library);
    }

    public function lineNumbers(): bool
    {
        return $this->lineNumbers;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function placeholders(): array
    {
        return $this->definitions()->toArray();
    }

    /**
     * With the URL of the editor and the names of the formats after a pipe,
     * see `Filters`
     */
    public function props(): array
    {
        return [...parent::props(), 'editorUrl' => $this->editorUrl(), 'filters' => Filters::names()];
    }

    public function size(): string|null
    {
        return $this->size;
    }

    /**
     * @return list<array{name: string, label: string, code: string}>
     */
    public function snippets(): array
    {
        $snippets = (array)$this->evaluate($this->snippets);

        return array_map(static function (string $name, array|string $snippet): array {
            $snippet = is_string($snippet) === true ? ['code' => $snippet] : $snippet;

            return [
                'name'  => $name,
                'label' => (string)($snippet['label'] ?? $name),
                'code'  => (string)($snippet['code'] ?? ''),
            ];
        }, array_keys($snippets), $snippets);
    }

    /**
     * The code and the changed snippets for the Panel. The snippets are an
     * object, also an empty one, as the Panel compares the JSON of both.
     */
    public function toFormValue(): mixed
    {
        if ($this->editSnippets === false) {
            return parent::toFormValue();
        }

        $value = self::decode($this->value);

        return ['code' => $value['code'], 'snippets' => (object)$value['snippets']];
    }

    public function toStoredValue(): mixed
    {
        return $this->value;
    }

    /**
     * @return array{mode: string, colors: array<string, string>}
     */
    public function theme(): array
    {
        $default = (string)$this->kirby()->option('grommasdietz.field-code.theme', 'kirby');

        return Theme::resolve(
            $this->theme ?? $default,
            (array)$this->kirby()->option('grommasdietz.field-code.themes', []),
            $default
        );
    }

    protected function validations(): array
    {
        return [
            ...parent::validations(),
            'placeholders' => function (): void {
                $errors = $this->isEmpty() === false ? $this->placeholderErrors() : [];

                if ($errors !== []) {
                    throw new InvalidArgumentException(message: implode('. ', $errors));
                }
            },
        ];
    }

    /**
     * Why the code cannot be saved. With `editSnippets`, the code that applies
     * is checked with the snippets that apply, and each changed snippet also
     * on its own.
     *
     * @return list<string>
     */
    private function placeholderErrors(): array
    {
        $definitions = $this->definitions();
        $snippets    = array_column($this->snippets(), 'code', 'name');

        if ($this->editSnippets === false) {
            return $definitions->errors($this->value, $snippets);
        }

        ['code' => $code, 'snippets' => $own] = self::decode($this->value);
        $snippets = array_replace($snippets, $own);
        $errors   = $definitions->errors($code !== '' ? $code : (string)$this->inherit(), $snippets);

        foreach ($own as $name => $snippet) {
            $errors = [...$errors, ...$definitions->forSnippets()->errors($snippet, array_diff_key($snippets, [$name => true]))];
        }

        return array_values(array_unique($errors));
    }

    private static function lines(string $code): string
    {
        return str_replace(["\r\n", "\r"], "\n", $code);
    }

    /**
     * The result of a query, or the value itself
     */
    private function evaluate(array|string|null $value): mixed
    {
        return is_string($value) === true ? $this->model()->query($value) : $value;
    }

    private function text(string|null $query): string|null
    {
        $text = (string)$this->evaluate($query);

        return $text !== '' ? $text : null;
    }
}
