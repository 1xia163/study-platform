<script setup>
import { computed } from 'vue'

/**
 * 页面标题区 —— 对应 02 设计：业务页标题 32px，桌面插画置右 210×130，
 * 手机改为标题下方的紧凑插画横幅 108×80（这里用整宽横幅）。
 *
 * art 传文字占位；artSrc 传图片路径（如 /illustrations/p02-plan-calendar.png），
 * 两者都不传时保持原样，只有标题和操作区。
 */
const baseUrl = import.meta.env.BASE_URL
const props = defineProps({
  title: { type: String, required: true },
  desc: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
  art: { type: String, default: '' },
  artSrc: { type: String, default: '' },
  backdrop: { type: String, default: 'grove' },
})

const artAlt = computed(() => props.art || props.title)
const campusBackdrop = computed(() => `${baseUrl}illustrations/campus-${props.backdrop}.webp`)

// A 线页面传绝对路径（/illustrations/...），B 线页面传相对路径（page-illustrations/...）。
// 统一去掉开头的斜杠后拼上 BASE_URL，两种写法都能正确加载，子路径部署也不会失效。
const resolvedArtSrc = computed(() => {
  if (!props.artSrc) return ''
  const src = props.artSrc
  if (/^(https?:|data:|\/\/)/i.test(src)) return src
  return baseUrl + src.replace(/^\/+/, '')
})
</script>

<template>
  <header class="page-header" :class="{ 'study-banner': artSrc }">
    <img
      v-if="artSrc"
      class="page-header__landscape"
      :class="{ 'page-header__landscape--blossoms': backdrop === 'blossoms' }"
      :src="campusBackdrop"
      alt=""
      decoding="async"
    />
    <div class="page-header__text">
      <p v-if="eyebrow" class="page-header__eyebrow">{{ eyebrow }}</p>
      <h1 class="page-header__title" :class="{ 'study-heading': artSrc }">{{ title }}</h1>
      <p v-if="desc" class="page-header__desc">{{ desc }}</p>
      <div v-if="$slots.actions" class="page-header__actions">
        <slot name="actions" />
      </div>
    </div>

    <div
      v-if="artSrc || art || $slots.art"
      class="page-header__art"
      :class="{ 'page-header__art--image': artSrc }"
      aria-hidden="true"
    >
      <slot name="art">
        <img v-if="artSrc" class="page-header__art-image" :src="resolvedArtSrc" :alt="artAlt" />
        <span v-else class="page-header__art-mark">{{ art }}</span>
      </slot>
    </div>
  </header>
</template>

<style scoped>
.page-header {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-4);
  margin-bottom: var(--sp-4);
}

.page-header__landscape {
  position: absolute;
  inset: 0 0 0 auto;
  z-index: -1;
  width: 76%;
  height: 100%;
  border-radius: inherit;
  object-fit: cover;
  object-position: center 60%;
  opacity: 0.4;
  filter: blur(1px);
  transform: scaleX(-1);
  mask-image: linear-gradient(90deg, transparent, black 24%, black 76%, transparent);
  pointer-events: none;
}

.page-header__landscape--blossoms {
  mask-image: linear-gradient(to left, transparent, black 24%);
}

.page-header__text {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}

.page-header__eyebrow {
  font-size: var(--fs-sub);
  color: var(--c-green);
}

.page-header__title {
  font-size: var(--fs-title);
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -0.01em;
}

.page-header__desc {
  max-width: 62ch;
  color: var(--c-text-muted);
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-1);
}

.page-header__art {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 210px;
  height: 130px;
  border-radius: var(--r-card);
  background: var(--c-green-soft);
}

.page-header__art--image {
  width: 300px;
  height: 185px;
  background: transparent;
}

.page-header__art-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: inherit;
}

.page-header__art-mark {
  padding: 0 var(--sp-2);
  font-size: var(--fs-sub);
  color: var(--c-green);
  text-align: center;
}

.page-header__art-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

@media (max-width: 767px) {
  .page-header__landscape {
    inset: auto 0 0;
    width: 100%;
    height: 65%;
  }

  .page-header {
    flex-direction: column;
    gap: var(--sp-2);
    margin-bottom: var(--sp-3);
  }
  .page-header__art--image {
    height: 115px;
  }

  .page-header__art {
    width: 100%;
    order: 2;
  }

  .page-header__art:not(.page-header__art--image) {
    height: 80px;
  }
}
</style>
