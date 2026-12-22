{{-- One testimonial. Props: $quote (quote, name, role, rating, and for a review url: the product's page or ''), $stars (bool), $star (the star SVG). --}}
<figure class="pkde-quote">
  @if ($stars && $quote['rating'] > 0)
    <div class="pkde-stars" role="img" aria-label="{{ esc_attr(sprintf(__('Rated %d out of 5', 'sage'), $quote['rating'])) }}">@for ($i = 0; $i < $quote['rating']; $i++){!! $star !!}@endfor</div>
  @endif
  {{-- data-pkde-label: the accessible name resources/js/quote-scroll.js gives the box when a long review scrolls (reviews only); nothing changes for a text that fits. --}}
  <blockquote data-pkde-label="{{ esc_attr($quote['name'] !== '' ? sprintf(__('Review by %s', 'sage'), $quote['name']) : __('Review', 'sage')) }}">{!! wp_kses_post(wpautop(esc_html($quote['quote']))) !!}</blockquote>
  {{-- Only a review scrolls, and only a review has a url key. Shown by resources/css/clamp.css while there is more below; hidden from a screen reader, which reads the whole text anyway. --}}
  @isset($quote['url'])
    <div class="pkde-quote__more" aria-hidden="true">{{ __('Scroll for more', 'sage') }}<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 5v14M5 12l7 7 7-7"/></svg></div>
  @endisset
  @if ($quote['name'] !== '' || $quote['role'] !== '')
    <figcaption>
      @if ($quote['name'] !== '')<span class="pkde-quote__name">{{ $quote['name'] }}</span>@endif{{ $quote['name'] !== '' && $quote['role'] !== '' ? ', ' : '' }}@if ($quote['role'] !== '')<span class="pkde-quote__role">@if (($quote['url'] ?? '') !== '')<a class="pkde-quote__link" href="{!! esc_url($quote['url']) !!}">{{ $quote['role'] }}</a>@else{{ $quote['role'] }}@endif</span>@endif
    </figcaption>
  @endif
</figure>
