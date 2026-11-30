@props([
  'ratio' => 'aspect-[4/3]',
  'label' => null,
])

{{-- An empty picture slot: the landscape of .pkde-scene (resources/css/sections.css), named for assistive technology by the label. --}}
<div {{ $attributes->merge(['class' => "{$ratio} pkde-scene rounded-2xl", 'role' => 'img', 'aria-label' => $label ?: __('Picture placeholder', 'sage')]) }}>
  @if ($label)
    <span>{{ $label }}</span>
  @endif
</div>
