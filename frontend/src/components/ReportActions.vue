<script setup lang="ts">
import { t } from '../i18n'
</script>

<template>
  <footer class="row report-actions">
    <a class="github-star" href="https://github.com/Xxm177/love-kline"
      target="_blank" rel="noopener noreferrer">
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="#ffcb51"
        stroke="#985b21" stroke-width="1.6" stroke-linejoin="round">
        <path d="m12 2.2 3.1 6.2 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1Z"/>
      </svg>
      {{ t('去 GitHub 点个 Star', 'Star on GitHub') }}
    </a>
    <slot/>
  </footer>
</template>

<style scoped>
.report-actions{justify-content:center;flex-wrap:wrap;gap:6px 22px;margin:14px 0 8px}
.github-star{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 17px;border:1px solid #e5c59e;border-radius:24px;background:#fff9eb;color:#603d29;text-decoration:none;font-size:14px;font-weight:600;line-height:1.4}
.github-star:hover{background:#fff1cb;border-color:#d6a05d}
.github-star:focus-visible{outline:3px solid var(--deep);outline-offset:4px}
</style>
