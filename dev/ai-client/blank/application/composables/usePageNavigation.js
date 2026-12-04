// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import { computed, inject, provide, readonly, shallowRef } from 'vue';

const navigationKey = Symbol('page-navigation');

export function providePageNavigation(pages, defaultPageId) {
  const route = shallowRef({ id: defaultPageId, filters: {} });
  const page = computed(() => pages.find(item => item.id === route.value.id));
  function navigate(id, filters = {}) {
    if (!pages.some(item => item.id === id)) return false;
    route.value = { id, filters: { ...filters } };
    return true;
  }
  const navigation = { page, filters: computed(() => readonly(route.value.filters)), navigate };
  provide(navigationKey, navigation);
  return navigation;
}

export function usePageNavigation() {
  return inject(navigationKey);
}
// end
