import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue';

export function useClientData() {
  const snapshot = shallowRef(null);
  function update() {
    snapshot.value = window.__KF_STUDIO_PREVIEW__?.snapshot ?? null;
  }
  onMounted(() => {
    update();
    window.addEventListener('kf-snapshot-change', update);
  });
  onBeforeUnmount(() => window.removeEventListener('kf-snapshot-change', update));
  return {
    point: computed(() => snapshot.value?.point ?? null),
    events: computed(() => snapshot.value?.events ?? []),
    mode: computed(() => snapshot.value?.mode ?? ''),
    pointError: computed(() => snapshot.value?.pointError ?? ''),
    alarmError: computed(() => snapshot.value?.alarmError ?? ''),
    alarmSourceErrors: computed(() => snapshot.value?.alarmSourceErrors ?? []),
  };
}
