<script setup>
defineProps({ name: String })
const paths = {
  cloud:"M7 19h11a4.5 4.5 0 0 0 .45-8.98A7 7 0 0 0 5 9.5 4.9 4.9 0 0 0 7 19Z",
  desktop:"M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8",
  upload:"M3 15v5h18v-5M12 16V3M6 9l6-6 6 6",
  download:"M3 15v5h18v-5M12 3v13M6 10l6 6 6-6",
  edit:"m3 21 5-1L21 7l-4-4L4 16zM14 6l4 4",
  lock:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list:"M3 5h18M3 12h18M3 19h18",
  heart:"M12 21C-7 9 6-2 12 6c6-8 19 3 0 15Z",
  trash:"M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7",
  magic:"M10 4c0 6 2 9 8 9-6 0-8 3-8 9 0-6-2-9-8-9 6 0 8-3 8-9ZM19 2v6M16 5h6",
  expand:"M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5",
  undo:"M3 8h12a6 6 0 0 1 0 12M8 3 3 8l5 5",
  redo:"M21 8H9a6 6 0 0 0 0 12M16 3l5 5-5 5",
  share:'M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm12 7a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM9 11l6.5-4.3M9 13l6.5 4.3',
  stack:'m2 7 10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6',
  book:'M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  bookmark:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5Z',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7',
  circle:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  code:'m6 7-5 5 5 5m12-10 5 5-5 5M14 4l-4 16',
  file:'M5 3h10l4 4v14H5zM9 11h6M9 15h5',
  profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  close:'m5 5 14 14M5 19 19 5',
  plus:'M3 12h18M12 3v18',
  send:'M12 21V3m-7 7 7-7 7 7',
  left:'m15 5-7 7 7 7',
  right:'m9 5 7 7-7 7',
}
</script>
<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" width="1.15em" height="1.15em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>
