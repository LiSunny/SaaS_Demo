<template>
  <div class="qr-code" :style="{ width: size + 'px', height: size + 'px' }">
    <div v-if="failed" class="qr-code__fallback">二维码生成失败</div>
    <!-- qrcode 库输出的是纯图形 SVG（文本已被编码进位矩阵），不含原始文本 -->
    <div v-else class="qr-code__svg" v-html="svg" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import QRCode from 'qrcode'

/**
 * QrCode.vue — 二维码渲染（SVG 内联，矢量清晰、无需图片资源）
 *
 * 内容变更时重新生成；生成失败降级为占位文案，不抛错打断页面。
 */
const props = withDefaults(defineProps<{ text: string; size?: number }>(), { size: 200 })

const svg = ref('')
const failed = ref(false)

watch(
  () => props.text,
  async (text) => {
    svg.value = ''
    failed.value = false
    if (!text) return
    try {
      svg.value = await QRCode.toString(text, {
        type: 'svg',
        margin: 1,
        width: props.size,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      })
    } catch {
      failed.value = true
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.qr-code {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  border-radius: 8px;
  overflow: hidden;
}
.qr-code__svg {
  width: 100%;
  height: 100%;
  line-height: 0;
}
.qr-code__svg :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}
.qr-code__fallback {
  font-size: 13px;
  color: #94a3b8;
}
</style>
