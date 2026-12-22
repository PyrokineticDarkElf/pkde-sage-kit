# Views grouped by use: blog/, shop/, pages/

The template keeps the default views in `resources/views/` in three folders. The kit makes WordPress find them (`app/template-folders.php`).

| Folder | Views |
|---|---|
| `blog/` | `home` (posts page), `archive`, `category`, `tag`, `author`, `single` (a post) |
| `shop/` | `archive-product` (the shop and the fallback for any product archive), `taxonomy-product_cat`, `taxonomy-product_tag`, `taxonomy-product_brand` (the template's folder copies; the kit now supplies `single-product` itself) |
| `pages/` | `front-page` (the demo front page; `page`, `404` and `search` are the kit's now) |
| (flat) | `index`, the page templates chosen in the editor (`template-about`, `template-contact`, ...), `layouts/`, `sections/`, `forms/` |

**How a view is found.** WordPress asks for a list of names, most specific first (`category-news.php`, `category.php`, `archive.php`, `index.php`). The kit adds the folder file right after each flat one: `category-news.php`, `blog/category-news.php`, `category.php`, `blog/category.php`, ... Acorn turns the list into view files. So:

* **A flat view always wins.** A site that has `resources/views/category.blade.php` keeps using it; the folder default is only the fallback. Nothing has to move when a site takes the kit.
* **Override one archive with one file.** `resources/views/taxonomy-product_brand.blade.php` (or `taxonomy-product_brand-{slug}.blade.php` for one brand) changes the brand archive and nothing else. The same for `category`, `tag`, `author`, `home`, `archive`.
* **A site may adopt the folders too**, for a view the kit does not have flat or one of the archives in [A site's own view beats the kit's](#a-sites-own-view-beats-the-kits): `git mv resources/views/category.blade.php resources/views/blog/`. View names change with the path (`blog.category`), so a composer registered for `category` needs the new name too.
* **Page templates stay where they are.** The editor stores a page template's file name, so moving `template-about.blade.php` would unassign every page that uses it.
* **Custom post types** (`single-project`, `archive-project`) and other taxonomies stay flat.

**Defaults, kept thin.** Each is the page header plus a kit partial: `blog/category` and `blog/tag` are the page header (which prints the term's description under the title) and `post-grid`; the three shop taxonomy views include `pkde-kit::partials.shop-archive` (WooCommerce prints a product category's description inside the product list); `shop/archive-product` serves the shop page and any product archive without its own view (three lines: `@include('pkde-kit::partials.shop-page')`; the layout, its variables and hooks are in [woocommerce-templates.md](woocommerce-templates.md#the-standard-shop-archive)).

## The kit supplies the archive views (2026.11.05)

The kit's `resources/views/` root holds `home`, `archive`, `category`, `tag`, `author`, `search`, `index`, `single`, `page`, `404`, `single-product`, `archive-product` and the three `taxonomy-product_*` views (the kit's views directory is the last location the view finder searches). A theme that has no file of that name uses the kit's, so a site no longer carries a copy: it **deletes** its own `home`, `archive`, `category`, `tag`, `author`, `search`, `index`, `single`, `page`, `404`, `single-product`, `archive-product` and `taxonomy-product_*` views when they only repeat these, and adds a flat file again for the ONE archive it wants to change. The blog archives are the page header, the term's description (category and tag), the posts and numeric pagination (`partials/pagination`, the shop's look); the shop archives are `partials/shop-page`.

Because the kit's `category` is found before `index`, a site that relied on its own `index.blade.php` for archives now gets the kit's page header and post grid; add a flat `archive.blade.php` to keep a different design (it serves categories and tags too; `author`, `home` and `search` need a file of their own). `single` is the blog single (docs/blog-single.md); `page` prints the shared page header on every page except the front page, and `pkde_kit/page_header` (`bool $show`, `WP_Post $page`) lets a site skip it for a page whose content brings its own title. The template no longer keeps its own copies of these views; `pages/front-page` (the demo front page) stays in the template.

## A site's own view beats the kit's

On the archives below, a view that only the kit has never wins over a view the site has for the same request, even when the kit's name is the more specific one. "The site" is the child theme and its parent theme, flat or in `blog/` and `shop/`. Among the site's own views the order is WordPress's: the most specific name first, flat before folder.

| Request | The site's views that beat the kit's, in order |
|---|---|
| Product category, tag, brand | `taxonomy-product_cat-{slug}`, `taxonomy-product_cat` (or `_tag`, `_brand`), `archive-product`, `taxonomy` |
| Blog category, tag | `category-{slug}`, `category` (or `tag`), `archive` |

* **A site with none of these** gets the kit's `taxonomy-product_*`, `category` or `tag` view. `index` does not count: every theme has one.
* **`archive-product` serves the product taxonomies**, as in WooCommerce itself, unless the site has a view for that taxonomy.
* **`taxonomy` counts.** A site that has a `taxonomy.blade.php` for another taxonomy and no `archive-product` gets it on product categories, tags and brands; add an `archive-product.blade.php` to keep the shop layout there.
* **Not covered:** the other requests (`home`, `author`, `search`, `404`, `single`, `page`, date archives and the shop page itself) still find a flat kit view before a site's view in a folder, so keep a site's own version of those flat.
