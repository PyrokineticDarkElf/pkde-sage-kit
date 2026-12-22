@props([
  'type' => null,
  'message' => null,
])

@php($class = match ($type) {
  'success' => 'text-green-900 bg-green-50',
  'caution' => 'text-yellow-900 bg-yellow-50',
  'warning' => 'text-red-900 bg-red-50',
  default => 'text-neutral-900 bg-neutral-100',
})

<div {{ $attributes->merge(['class' => "px-2 py-1 {$class}"]) }}>
  {!! $message ?? $slot !!}
</div>
