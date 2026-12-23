<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import type { DefaultTheme } from 'vitepress'
import { computed } from 'vue'

const { theme } = useData<DefaultTheme.Config>()
const chapters = computed(() => {
  const sidebar = theme.value.sidebar
  if (!sidebar || Array.isArray(sidebar)) return []
  const book = sidebar['/gui/']
  const entries = Array.isArray(book) ? book : book?.items ?? []
  return entries.filter(entry => entry.items?.length)
})
</script>

<template>
  <nav aria-label="教材目录">
    <details v-for="(chapter, i) in chapters" :key="chapter.text" :open="i === 0">
      <summary>{{ chapter.text }}</summary>
      <ol>
        <li v-for="entry in chapter.items" :key="entry.link">
          <a v-if="entry.link" :href="withBase(entry.link)">{{ entry.text }}</a>
        </li>
      </ol>
    </details>
  </nav>
</template>

<style scoped>
nav { margin-top: 32px; }
details { border-top: 1px solid var(--vp-c-divider); }
summary { cursor: pointer; padding: 16px 0; font-weight: 600; }
summary::marker, li::marker { color: var(--vp-c-brand-1); }
ol { margin: 0 0 24px 20px; }
</style>
