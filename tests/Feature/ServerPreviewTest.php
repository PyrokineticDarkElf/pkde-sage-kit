<?php

// The editor's server-rendered preview and its empty-state placeholder live in resources/js/server-preview.jsx; these blocks use it instead of a copy.
it('keeps the server-side-render fallback of the product loop and testimonials blocks in the shared component', function () {
    $root = dirname(__DIR__, 2);

    expect(file_get_contents("$root/resources/js/server-preview.jsx"))->toContain('window.wp?.serverSideRender', 'EmptyResponsePlaceholder');

    foreach (['product-loop', 'quotes'] as $block) {
        expect(file_get_contents("$root/resources/blocks/$block/edit.jsx"))->toContain('<ServerPreview')->not->toContain('window.wp?.serverSideRender');
    }
});
