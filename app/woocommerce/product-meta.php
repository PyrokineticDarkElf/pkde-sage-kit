<?php

namespace App;

/**
 * The category and tag line under a product's title goes through one named filter, so a site can replace or remove it without unhooking the kit's callback.
 * `pkde_kit/product_meta` (string $html, \WC_Product $product): the pills as the kit prints them; return another string to replace them, '' to print nothing.
 */
function filter_product_meta(string $html, $product): string
{
    return (string) apply_filters('pkde_kit/product_meta', $html, $product);
}
