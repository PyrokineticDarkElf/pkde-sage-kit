{{--
  $cardStyle only ever arrives here already set in the including view's own
  scope (Blade @include shares the caller's variables automatically) —
  content.blade.php sets it from a themed loop block's `cardStyle`
  attribute; content-single.blade.php never does, so
  it's undefined there and this partial keeps its original neutral-500/700
  hierarchy unchanged. Only actually switches for 'tinted'/'bold' — the
  original hierarchy is *for* a plain white card/page, and neutral-500 date
  text against a saturated 'bold' card background is genuinely low-contrast
  (confirmed directly, not theoretical) the same way the card's own
  title/excerpt would have been before those were switched to
  --pkde-card-content/-accent — see partials/content.blade.php's own
  comment on $cardStyle.
--}}
@php($cardStyle ??= 'white')
<p @class([
  'pkde-meta text-sm',
  'text-neutral-600' => $cardStyle === 'white',
  'text-[color:var(--pkde-card-content)] opacity-75' => $cardStyle !== 'white',
])>
  <time class="dt-published" datetime="{{ get_post_time('c', true) }}">
    {{ get_the_date() }}
  </time>
  {{-- No author link when the author has no display name: an empty link has no accessible name (axe link-name). --}}
  @if (get_the_author() !== '')
    <span class="pkde-meta__sep" aria-hidden="true">&middot;</span>
    <span class="pkde-meta__by">{{ __('By', 'sage') }}</span>
    {{-- The author's initial in a circle: shown by the Recent Posts "panel" layout only (no gravatar request). --}}
    <span class="pkde-avatar" aria-hidden="true">{{ mb_strtoupper(mb_substr((string) get_the_author(), 0, 1)) }}</span>
    @php($authorClasses = ['p-author h-card font-medium', 'text-neutral-700 hover:text-neutral-900' => $cardStyle === 'white', 'text-[color:var(--pkde-card-content)] hover:text-[color:var(--pkde-card-accent)]' => $cardStyle !== 'white'])
    {{-- The byline links to the author's archive while it exists (\App\byline_links_to_archive(): Rank Math can switch author archives off). --}}
    @if (\App\byline_links_to_archive())
      <a href="{{ get_author_posts_url(get_the_author_meta('ID')) }}" @class($authorClasses)>
        {{ get_the_author() }}
      </a>
    @else
      <span @class($authorClasses)>
        {{ get_the_author() }}
      </span>
    @endif
  @endif
  {{-- The date and the first category on one line, for the Recent Posts article look (resources/css/pattern-layouts.css); hidden everywhere else. --}}
  @php($metaCategory = get_the_category()[0] ?? null)
  <span class="pkde-meta__line"><time datetime="{{ get_post_time('c', true) }}">{{ get_the_date() }}</time>@if ($metaCategory) <span aria-hidden="true">|</span> <a href="{{ get_term_link($metaCategory) }}">{{ $metaCategory->name }}</a>@endif</span>
  @if (! empty($showReadingTime))
    <span aria-hidden="true">&middot;</span>
    <span>{{ \App\ReadingTime::forPost(null, $renderedContent ?? null) }}</span>
  @endif
</p>
