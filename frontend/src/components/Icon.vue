<script setup lang="ts">
const paths = {
  link: 'M10 13a5 5 0 0 0 7.1.1l3-3a5 5 0 0 0-7.1-7.1L11 5M14 11a5 5 0 0 0-7.1-.1l-3 3a5 5 0 0 0 7.1 7.1l2-2',
  edit: 'M14 5 4 15l-1 6 6-1L20 9q3-3 0-6t-6 2z M14 5l5 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.3c-1 .8-2 1.2-2 2.7 M12 17h.01',
  shield: 'M12 2 3.8 5v6c0 5 3.2 8.5 8.2 11 5-2.5 8.2-6 8.2-11V5Z M8.8 11.8l2.3 2.4 4.5-4.7',
  chat: 'M7 3.5h10a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-5L6.5 22v-3.6A5 5 0 0 1 2 13.5v-5a5 5 0 0 1 5-5Z M8 11h.1 M12 11h.1 M16 11h.1',
  dice: 'M6 2h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z M7 7h.1 M7 17h.1 M17 7h.1 M17 17h.1 M12 12h.1',
  arrow: 'M3 12h17 M13 5l7 7-7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  paste: 'M8 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M8 4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z M8.5 12h7 M8.5 16h5',
  file: 'M2 7a3 3 0 0 1 3-3h4l3 3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z M12 16V10 M9 13l3-3 3 3',
  close: 'M6 6l12 12M18 6 6 18',
  again: 'M3 4v6h6 M3 10a9 9 0 1 1 2.5 9',
  save: 'M12 2v13 M7 10l5 5 5-5 M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  spark: 'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9z M19 1v7M15.5 4.5h7',
  chart: 'M3 4v14q0 3 3 3h15 M6 14l5-6 4 4 6-8',
  heart: 'M12 21C-8 9 6-3 12 6c6-9 20 3 0 15Z',
  bin: 'M3 6h18M9 6V3h6v3M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14M10 10v7m4-7v7',
  book: 'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
}
defineProps<{name:keyof typeof paths}>()
</script>
<template>
  <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>
