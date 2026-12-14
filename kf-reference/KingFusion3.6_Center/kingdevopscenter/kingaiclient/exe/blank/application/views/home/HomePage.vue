<script setup>
defineProps({ filters: Object });
</script>

<template>
  <main class="home-page" aria-label="首页">
    <h1>首页</h1>
  </main>
</template>

<style scoped>
.home-page { padding: var(--app-space); }
h1 { margin: 0; font-size: 1.5rem; }
</style>
