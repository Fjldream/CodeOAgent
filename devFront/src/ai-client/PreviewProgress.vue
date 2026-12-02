<!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
<script setup>
defineProps({ label: { type: String, required: true } });
</script>

<template>
  <div class="preview-mask" role="progressbar" :aria-label="label">
    <div class="loading-indicator">
      <span class="spinner" aria-hidden="true"></span>
      <span>{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
.preview-mask {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  background: rgb(246 249 254 / 87%);
  cursor: progress;
}
.loading-indicator {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 12px;
  color: #344967;
  font: 500 14px/1.5 system-ui, sans-serif;
  text-align: center;
}
.spinner {
  width: 30px;
  height: 30px;
  box-sizing: border-box;
  border: 3px solid #cedaf0;
  border-top-color: #315fca;
  border-radius: 50%;
}
@media (prefers-reduced-motion: no-preference) {
  .spinner { animation: preview-spin 800ms linear infinite; }
  @keyframes preview-spin { to { transform: rotate(1turn); } }
}
</style>
<!-- end -->
