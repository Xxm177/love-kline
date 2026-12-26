<script setup lang="ts">
import Icon from './Icon.vue'
import { en, switchLanguage, t } from '../i18n'
defineProps<{ result: boolean }>()
defineEmits<{ clear: []; share: []; help: [] }>()
const publicMode = import.meta.env.MODE === 'public'
</script>

<template>
  <header class="top row between">
    <div class="brand" translate="no">
      <svg viewBox="0 0 44 40" width="40" height="38" fill="none" aria-hidden="true">
        <path d="M22 38C18 36 2 25 2 14C2 3 15-2 22 8C31-2 43 4 42 15C41 24 28 35 22 38Z" fill="#f4475c"/>
        <path d="M9 20h7l3-7 5 13 3-8h7" stroke="#fff" stroke-width="2.9" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>Love Kline
    </div>
    <div class="row nav">
      <button v-if="result" class="link" @click="$emit('clear')"><Icon name="bin"/>{{ t('清空退出', 'Clear') }}</button>
      <button v-else-if="publicMode" class="link" @click="$emit('share')"><Icon name="link"/>{{ t('邀请朋友', 'Invite') }}</button>
      <button class="link help" @click="$emit('help')"><Icon name="help"/>{{ t('怎么用', 'Help') }}</button>
      <button class="lang-switch" :lang="en?'zh-CN':'en'" translate="no" @click="switchLanguage">
        <span>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M2.5 12h19"/>
          </svg>
          {{ t('English', '中文') }}
        </span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.brand{white-space:nowrap}
.lang-switch span{display:inline-flex;align-items:center;gap:6px;font-size:14px;color:#7c4441;background:#fffefb;border:1px solid #eacfc4;border-radius:20px;min-height:34px;padding:0 13px}
.lang-switch:hover span{color:var(--deep);border-color:#ed8592}
@media(max-width:570px){
  .nav{gap:12px}
  .lang-switch span{padding:0 9px}
  .nav .icon,.lang-switch svg{display:none}
  .top{gap:6px}
}
@media(max-width:410px){
  .brand{font-size:18px;gap:3px}
  .brand svg{width:25px}
  .nav{gap:9px}
  .lang-switch span{padding:0 7px}
}
@media(max-width:359px){
  .top{flex-wrap:wrap;justify-content:center;padding:9px 0 2px;gap:0 12px}
  .brand{flex-basis:100%;justify-content:center}
  .nav{gap:18px}
}
</style>
