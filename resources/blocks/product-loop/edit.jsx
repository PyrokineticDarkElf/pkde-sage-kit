import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import { PanelBody, RangeControl, SelectControl, TextControl, TextareaControl, ToggleControl, Placeholder } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import metadata from './block.json';
import { CategoryField, useProductCategories } from '../../js/product-category-fields.jsx';
import { CardColourPanel } from '../../js/card-colour-panel.jsx';

const ORDER_OPTIONS = [
  { value: 'menu_order', label: __('Shop order', 'sage') },
  { value: 'popularity', label: __('Best selling', 'sage') },
  { value: 'rating', label: __('Top rated', 'sage') },
  { value: 'date', label: __('Newest', 'sage') },
  { value: 'price', label: __('Price', 'sage') },
  { value: 'title', label: __('Name', 'sage') },
  { value: 'rand', label: __('Random', 'sage') },
];

function Preview({ attributes }) {
  const ServerSideRender = window.wp?.serverSideRender;

  if (!ServerSideRender) {
    return <Placeholder icon="products" label={__('Product Loop', 'sage')} />;
  }

  return (
    <ServerSideRender
      block={metadata.name}
      attributes={attributes}
      EmptyResponsePlaceholder={() => <Placeholder icon="products" label={__('Product Loop', 'sage')}>{__('No products match.', 'sage')}</Placeholder>}
    />
  );
}

function Edit({ attributes, setAttributes }) {
  const { limit, columns, source, orderby, order, categories, excludeCategories, heading, description, viewAll, layout, viewAllTab, cardLook, headingTab } = attributes;
  const available = useProductCategories();
  const blockProps = useBlockProps();

  return (
    <>
      <InspectorControls>
        <PanelBody title={__('Products', 'sage')}>
          <SelectControl label={__('Show', 'sage')} value={source || 'all'} options={[{ value: 'all', label: __('Products, by category and order', 'sage') }, { value: 'featured', label: __('Only featured products', 'sage') }, { value: 'onsale', label: __('Only products on sale', 'sage') }]} onChange={(value) => setAttributes({ source: value })} help={__('Featured products are the ones marked "This is a featured product" in the product editor.', 'sage')} />
          <RangeControl label={__('Number of products', 'sage')} min={1} max={48} value={limit} onChange={(value) => setAttributes({ limit: value })} />
          <RangeControl label={__('Columns', 'sage')} min={1} max={6} value={columns} onChange={(value) => setAttributes({ columns: value })} />
          <SelectControl label={__('Layout', 'sage')} value={layout || 'grid'} options={[{ value: 'grid', label: __('Grid', 'sage') }, { value: 'rail', label: __('Row that scrolls', 'sage') }, { value: 'feature', label: __('One large card beside a list', 'sage') }, { value: 'intro', label: __('Heading beside the products', 'sage') }]} onChange={(value) => setAttributes({ layout: value })} />
          <SelectControl label={__('Order by', 'sage')} value={orderby} options={ORDER_OPTIONS} onChange={(value) => setAttributes({ orderby: value })} />
          <SelectControl
            label={__('Sort direction', 'sage')}
            value={order}
            options={[{ value: 'ASC', label: __('Ascending', 'sage') }, { value: 'DESC', label: __('Descending', 'sage') }]}
            onChange={(value) => setAttributes({ order: value })}
          />
        </PanelBody>
        <PanelBody title={__('Categories', 'sage')}>
          <CategoryField
            label={__('Include categories', 'sage')}
            help={__('Only products in these categories. Leave empty for all.', 'sage')}
            value={categories}
            onChange={(value) => setAttributes({ categories: value })}
            categories={available}
          />
          <CategoryField
            label={__('Exclude categories', 'sage')}
            help={__('Leave out products in these categories.', 'sage')}
            value={excludeCategories}
            onChange={(value) => setAttributes({ excludeCategories: value })}
            categories={available}
          />
        </PanelBody>
        <PanelBody title={__('Section heading', 'sage')} initialOpen={false}>
          <TextControl label={__('Heading', 'sage')} value={heading} onChange={(value) => setAttributes({ heading: value })} help={__('Leave empty for no heading.', 'sage')} />
          <TextareaControl label={__('Description', 'sage')} value={description} onChange={(value) => setAttributes({ description: value })} />
          <ToggleControl label={__('Show a "View all products" link', 'sage')} checked={!!viewAll} onChange={(value) => setAttributes({ viewAll: value })} />
          {viewAll && (
            <SelectControl
              label={__('Show the link as', 'sage')}
              value={viewAllTab || ''}
              options={[{ value: '', label: __('A link beside the heading', 'sage') }, { value: 'tab', label: __('A "Shop all" pill under the products', 'sage') }, { value: 'pinned', label: __('A "Shop all" tab on the bottom edge of the section', 'sage') }, { value: 'link', label: __('A "View more" link with an arrow under the products', 'sage') }]}
              onChange={(value) => setAttributes({ viewAllTab: value })}
            />
          )}
          <ToggleControl label={__('Heading as a tab hanging from the top of the section', 'sage')} checked={!!headingTab} onChange={(value) => setAttributes({ headingTab: value })} />
          <SelectControl
            label={__('Card look', 'sage')}
            value={cardLook || ''}
            options={[{ value: '', label: __('The site\'s default card', 'sage') }, { value: 'plain', label: __('The shop\'s standard card', 'sage') }, { value: 'tiles', label: __('Tiles: picture inset, SKU, bold price, full-width button', 'sage') }, { value: 'centred', label: __('Centred: picture tile, name, price and a rounded button', 'sage') }, { value: 'detailed', label: __('Detailed: SKU, price, rating and a button in a framed card', 'sage') }, { value: 'framed', label: __('Framed: badges at the picture corners, a coloured name, a full-width button', 'sage') }]}
            onChange={(value) => setAttributes({ cardLook: value })}
          />
        </PanelBody>
        <CardColourPanel attributes={attributes} setAttributes={setAttributes} />
      </InspectorControls>

      <div {...blockProps}>
        <Preview attributes={attributes} />
      </div>
    </>
  );
}

registerBlockType(metadata, {
  edit: Edit,
  save: () => null,
});
