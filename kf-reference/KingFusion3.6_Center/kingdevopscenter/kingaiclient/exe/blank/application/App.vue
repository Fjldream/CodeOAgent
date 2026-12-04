<!-- modified by jinlong.feng at 2026-12-03 智能客户端多页工程 -->
<script setup>
import AppLayout from './layouts/AppLayout.vue';
import { pages, defaultPageId } from './router/pages.js';
import { providePageNavigation } from './composables/usePageNavigation.js';

const { page, filters, navigate } = providePageNavigation(pages, defaultPageId);
</script>

<template>
  <AppLayout :pages="pages" :current-id="page.id" @navigate="navigate">
    <component :is="page.component" :key="page.id" :filters="filters" />
  </AppLayout>
</template>
<!-- end -->
