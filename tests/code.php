<?php

use GrommasDietz\Code\Field\CodeField;
use GrommasDietz\Code\Markup;
use GrommasDietz\Code\Placeholders;
use GrommasDietz\Code\Template;
use GrommasDietz\Code\Theme;
use Kirby\Cms\App;
use Kirby\Cms\Page;
use Kirby\Filesystem\Dir;
use Kirby\Form\Form;

require dirname(__DIR__) . '/vendor/autoload.php';
$plugins = require __DIR__ . '/Support/plugins.php';
$root = sys_get_temp_dir() . '/code-' . bin2hex(random_bytes(6));

$check = static function (bool $condition, string $message): void {
    if ($condition === false) {
        throw new RuntimeException($message);
    }
};

try {
    $app = new App([
        'roots'      => ['index' => $root, 'plugins' => $plugins, 'runtime' => $root . '/runtime'],
        'options'    => [
            'grommasdietz.field-code.filters' => ['shout' => static fn (string $value): string => strtoupper($value) . '!', 'wrap' => static fn (string $value, string|null $text): string => $text . $value . $text],
            'grommasdietz.field-code.themes'  => ['house' => ['mode' => 'dark', 'tag' => '#f00']],
        ],
        'blueprints' => ['pages/template' => ['fields' => [
            'html'  => ['type' => 'code', 'inspect' => true, 'placeholders' => ['name' => ['label' => 'Name', 'required' => true], 'rows' => ['label' => 'Rows', 'list' => true, 'fields' => ['cell' => 'Cell']]]],
            'theme' => ['type' => 'code', 'inspect' => 'page.slug', 'inherit' => 'page.title', 'files' => ['a.svg'], 'snippets' => ['foot' => '<hr>', 'head' => ['label' => 'Head', 'code' => '<h1>']]],
            'plain' => ['type' => 'code', 'language' => 'css', 'theme' => 'house', 'check' => 'email'],
            'wrong' => ['type' => 'code', 'check' => 'nope'],
            'parts' => ['type' => 'code', 'editSnippets' => true, 'inherit' => 'page.title', 'placeholders' => ['name' => ['label' => 'Name', 'required' => true], 'rows' => ['label' => 'Rows', 'list' => true, 'required' => true, 'fields' => ['cell' => 'Cell']]], 'snippets' => ['rows' => '<li>{{ cell }}</li>', 'head' => '<h1>{{ name }}</h1>']],
        ]]],
    ]);
    $app->impersonate('kirby');

    // values are escaped, lists repeat and print their snippet for each entry
    $render = static fn (string $code, array $values = [], array $parts = []): string => (new Template($code))->render($values, $parts);
    $check($render('<p>{{ a }}</p>', ['a' => "<b>\nx"]) === "<p>&lt;b&gt;<br>\nx</p>", 'A value must be escaped');
    $check($render('{{a}}', ['a' => new Markup('<b>')]) === '<b>', 'Markup must stay as it is');
    $check($render('{{# l }}[{{ x }}{{ y }}]{{/ l }}', ['l' => [['x' => 1], ['x' => 2]], 'y' => 'o']) === '[1o][2o]', 'A list must repeat with the values around it');
    $check($render('<ul>{{ l }}</ul>', ['l' => [['x' => 1], ['x' => 2]], 'y' => 'o'], ['l' => '<li>{{ x }}{{ y }}</li>']) === '<ul><li>1o</li><li>2o</li></ul>', 'A list must print its snippet for each entry, with the values around it');
    $check($render('{{ a }}', ['a' => ['b' => 1, 'x' => 2], 'x' => 3], ['a' => '{{ b }}{{ x }}']) === '12', 'A value with fields must print its snippet with its fields first');
    $check($render('{{ l }}', ['l' => []], ['l' => '<li></li>']) === '' && $render('{{ l }}', ['l' => [['x' => 1]]]) === '', 'An empty list or one without a snippet must print nothing');
    $check($render('{{ l }}', ['l' => [[]]], ['l' => 'x{{ l }}']) === 'x', 'A part must not repeat itself without end');
    $check($render('{{# a }}yes{{/ a }}{{^ a }}no{{/ a }}', ['a' => true]) === 'yes' && $render('{{# a }}yes{{/ a }}{{^ a }}no{{/ a }}', ['a' => null]) === 'no', 'A section must depend on its value');
    $check($render('{{ a.b }}{{ a.c }}', ['a' => ['b' => 1]]) === '1{{ a.c }}', 'An unknown name must stay visible');
    $check($render('a{{# l }}b') === 'a' && $render('a{{/ l }}b') === 'ab', 'A missing end must not stop the output');
    $check($render('{{ a }}', ['a' => '{{ b }}', 'b' => 'secret']) === '{{ b }}', 'A value must not be read as a template');

    // formats after a pipe, in the language of the document
    Kirby\Toolkit\I18n::$locale = 'de_DE';
    $day = new DateTimeImmutable('2026-12-01 10:00');
    $check($render('{{ d }}|{{ d | short }}|{{ d | long }}|{{ d|full }}', ['d' => $day]) === '01.12.2026|01.12.26|1. Dezember 2026|Dienstag, 1. Dezember 2026', 'A date must have its formats');
    $check($render('{{ d | date("d. MMMM y") }}|{{ d | date("y") | upper }}', ['d' => $day]) === '1. Dezember 2026|2026', 'A date must take a pattern');
    $check($render('{{ s | long }}|{{ s }}|{{ t | upper }}|{{ t | lower }}', ['s' => '2026-12-01', 't' => 'Ab']) === '1. Dezember 2026|2026-12-01|AB|ab', 'Text must take its formats, a day as text those of a date');
    $check($render('{{ x | long }}{{ t | nope }}', ['t' => 'a']) === '{{ x | long }}a', 'An unknown name must stay visible with its format, an unknown format must change nothing');
    $check($render('{{ t | shout }}|{{ t | wrap("-") }}', ['t' => 'a']) === 'A!|-a-', 'A format of the config must apply with its text in brackets');

    // a preview of the names, with one entry for a list
    $written = Placeholders::from(['name' => 'Name', 'rows' => ['label' => 'Rows', 'list' => true, 'fields' => ['cell' => 'Cell']], 'from' => ['label' => 'From', 'fields' => ['city' => 'City']]])->asWritten();
    $check($render('{{ name | long }}{{# name }}!{{/ name }}{{^ name }}?{{/ name }}{{ from.city }}<ul>{{ rows }}</ul>', $written, ['rows' => '<li>{{ cell | upper }}</li>']) === '{{ name | long }}!{{ from.city }}<ul><li>{{ cell | upper }}</li></ul>', 'The names must print as they are written');

    $check($render('{{# l }}{{> cell }}{{/ l }}', ['l' => [['x' => 1], ['x' => 2]]], ['cell' => '[{{ x }}]']) === '[1][2]', 'A snippet must have the values around it');
    $check($render('{{> a }}{{> b }}', [], ['a' => 'x{{> a }}']) === 'x{{> a }}{{> b }}', 'A snippet that is unknown or inside itself must stay visible');

    // the preview finds each element by its place in the code, as `elements.js` does
    $marked = Template::mark('<!-- <i> --><p class="a>b">x<br/></p><style>a<b</style><TD>{{# l }}<b>{{/ l }}</td></p>', 'row');
    $check($marked === '<!-- <i> --><p data-code="row:0" class="a>b">x<br data-code="row:1"/></p><style data-code="row:2">a<b</style><TD data-code="row:3">{{# l }}<b data-code="row:4">{{/ l }}</td></p>', 'Each element must have its place in the code');
    $check($render(Template::mark('{{# l }}<i>{{ x }}</i>{{/ l }}'), ['l' => [['x' => 1], ['x' => 2]]]) === '<i data-code=":0">1</i><i data-code=":0">2</i>', 'A repeated element must keep its place');

    // what cannot be saved
    $placeholders = Placeholders::from([
        'title' => ['label' => 'Title', 'required' => true],
        'rows'  => ['label' => 'Rows', 'required' => true, 'list' => true, 'fields' => ['title' => 'Cell', 'rows' => 'Inner']],
        'from'  => ['label' => 'From', 'fields' => ['name' => 'Name']],
    ]);
    $errors = static fn (string $code): int => count($placeholders->errors($code));
    $check($errors('{{ title }}{{ rows }}') === 0, 'All required placeholders must be enough');
    $check($errors('{{ title }}{{# rows }}{{ title }}{{/ rows }}') === 0, 'A field of a list must not count as another placeholder');
    $check($errors('{{ rows }}') === 1 && $errors('{{ title }}{{ title }}{{ rows }}') === 1, 'A required placeholder must be there once');
    $check($errors('{{ title }}{{ rows }}{{ from.name }}{{ from.name }}') === 0, 'An optional placeholder can repeat');
    $check($errors('{{ title }}{{ rows }}{{ from.age }}') === 1 && $errors('{{ title }}{{ rows }}{{ cell }}') === 1, 'Unknown names must be found');
    $check($errors('{{ title }}{{# rows }}') === 1 && $errors('{{ title }}{{ rows }}{{/ from }}') === 1, 'A section without an end or start must be found');

    $check($placeholders->errors('{{> head }}{{ rows }}', ['head' => '{{ title }}']) === [], 'A placeholder in a snippet must count');
    $check($placeholders->errors('{{> head }}{{ title }}{{ rows }}', ['head' => '{{ title }}']) !== [], 'A placeholder in the code and a snippet must count twice');
    $check($errors('{{ title }}{{ rows }}{{> head }}') === 1, 'An unknown snippet must be found');
    $check($errors('{{ title | long }}{{ rows }}') === 0 && $errors('{{ title | nope }}{{ rows }}') === 1, 'An unknown format must be found');
    $check($placeholders->errors('{{ title }}{{# rows }}{{> cell }}{{/ rows }}', ['cell' => '{{ title }}']) === [], 'A snippet must know the fields of the list around it');
    $check($placeholders->errors('{{ title }}{{ rows }}', ['rows' => '<li>{{ title }}{{ rows }}</li>']) === [], 'The snippet of a list must have the fields of its entry first');
    $check(Placeholders::from(['title' => ['label' => 'Title', 'required' => true], 'rows' => ['label' => 'Rows', 'required' => true, 'list' => true, 'fields' => ['cell' => 'Cell']]])->errors('{{ rows }}', ['rows' => '<li>{{ cell }}{{ title }}{{# rows }}{{/ rows }}</li>']) === [], 'A placeholder in the snippet of a list must count, and the list only once');
    $check(count($placeholders->errors('{{ title }}{{ rows }}', ['rows' => '{{ nope }}'])) === 1 && $placeholders->errors('{{ title }}{{# rows }}{{/ rows }}', ['rows' => '{{ nope }}']) === [], 'Only a list that prints its snippet must check it');

    // the field keeps the code as it is
    $page = new Page(['slug' => 'test', 'template' => 'template']);
    $form = static fn (array $input): Form => Form::for($page)->fill(input: $input);
    $code = "<p class=\"a\">{{ name }}</p>\n\t<b>ü</b>\n";
    $check($form(['html' => str_replace("\n", "\r\n", $code)])->toStoredValues()['html'] === $code, 'Only the line breaks of the code may change');
    $check($form(['html' => $code])->errors() === [] && isset($form(['html' => '<p>'])->errors()['html']) === true, 'A field without a required placeholder must be invalid');
    $check($form(['html' => ''])->errors() === [], 'An empty optional field must be valid');

    $field = $form([])->field('plain');
    $check($field instanceof CodeField && $field->toArray()['theme']['mode'] === 'dark' && $field->toArray()['theme']['colors']['tag'] === '#f00', 'A theme of the config must work in a blueprint');
    $check($field->toArray()['language'] === 'css' && $field->toArray()['placeholders'] === [] && $field->toArray()['check'] === 'email', 'The props must reach the Panel');
    $check($form([])->field('wrong')->toArray()['type'] === 'info', 'An unknown check must be an error');

    $check($form([])->field('html')->toArray()['inspect'] === '' && $form([])->field('theme')->toArray()['inspect'] === 'test' && ($field->toArray()['inspect'] ?? null) === null, 'The name of the code in the preview must reach the Panel');

    $props = $form([])->field('theme')->toArray();
    $check($props['inherit'] === 'test' && $props['files'] === ['a.svg'] && array_column($props['snippets'], 'code', 'label') === ['foot' => '<hr>', 'Head' => '<h1>'], 'The inherited code, files and snippets must reach the Panel');

    // snippets that are changed in the field belong to its value, an empty one follows the one above
    $check(CodeField::encode(['code' => "<p>\r\n", 'snippets' => ['rows' => '<ol>', 'head' => ' ']]) === '{"code":"<p>\n","snippets":{"rows":"<ol>"}}' && CodeField::encode(['code' => '', 'snippets' => []]) === '', 'A value must be stored as JSON without empty snippets');
    $check(CodeField::decode('<p>{{ name }}</p>') === ['code' => '<p>{{ name }}</p>', 'snippets' => []] && CodeField::decode(CodeField::encode(['snippets' => ['b' => '2', 'a' => '1', '../x' => '3']]))['snippets'] === ['a' => '1', 'b' => '2'], 'Code alone and JSON must both be read, without names that the code cannot use');
    $parts = static fn (array|string $value, string $title = '{{ name }}{{ rows }}'): Form => Form::for(new Page(['slug' => 'parts', 'template' => 'template', 'content' => ['title' => $title]]))->fill(input: ['parts' => $value]);
    $value = ['code' => '{{ name }}<ol>{{ rows }}</ol>', 'snippets' => ['rows' => '<li>{{ cell }}</li>']];
    $check($parts($value)->toStoredValues()['parts'] === CodeField::encode($value) && json_encode($parts($value)->field('parts')->toFormValue()) === json_encode(['code' => $value['code'], 'snippets' => $value['snippets']]) && json_encode($parts('')->field('parts')->toFormValue()) === '{"code":"","snippets":{}}', 'The Panel must get the code and snippets as an object, the storage JSON');
    $check($parts(['snippets' => ['rows' => '<b>{{ cell }}</b>', 'head' => '{{ cell }}']])->errors() === [], 'A changed snippet must be valid with the code above, and one that is not used also with a field of a list');
    $check(isset($parts(['code' => '{{ name }}{{ rows }}{{> head }}', 'snippets' => ['head' => '<h1>{{ cell }}</h1>']])->errors()['parts']) === true, 'A field of a list must only be known in its entries');
    $check(isset($parts(['snippets' => ['head' => '{{ nope }}']])->errors()['parts']) === true && isset($parts(['snippets' => ['rows' => '{{ name }}']])->errors()['parts']) === true, 'Unknown names in a snippet and mistakes that it makes in the code must be found');
    $check($parts([])->errors() === [] && $parts([])->toStoredValues()['parts'] === '', 'An empty value must follow the code above');

    $themes = $app->option('grommasdietz.field-code.themes');
    $theme  = static fn (string $name): string => Theme::resolve($name, $themes, 'kirby')['mode'];
    $check([$theme('auto'), $theme('light'), $theme('dark'), $theme('github'), $theme('github-dark')] === ['auto', 'light', 'dark', 'auto', 'dark'], 'A theme must follow the Panel or keep its mode');

    echo "Code checks passed.\n";
} finally {
    Dir::remove($root);
}
