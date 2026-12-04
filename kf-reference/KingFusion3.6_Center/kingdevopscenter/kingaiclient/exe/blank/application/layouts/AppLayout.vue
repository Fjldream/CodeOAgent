<!-- modified by jinlong.feng at 2026-12-03 智能客户端多页工程 -->
<script setup>
defineProps({ pages: { type: Array, required: true }, currentId: { type: String, required: true } });
defineEmits(['navigate']);
</script>

<template>
  <div class="app-layout">
    <nav v-if="pages.length > 1" aria-label="页面导航" class="app-nav">
      <el-button v-for="item in pages" :key="item.id" :type="item.id === currentId ? 'primary' : 'default'"
        :aria-current="item.id === currentId ? 'page' : undefined" @click="$emit('navigate', item.id)">{{ item.title }}</el-button>
    </nav>
    <slot />
  </div>
</template>

<style scoped>
.app-layout { min-width: 0; min-height: 100vh; }
.app-nav { display: flex; flex-wrap: wrap; gap: 8px; padding: var(--app-space); }
.app-nav .el-button { margin: 0; }
</style>
<!-- end -->
