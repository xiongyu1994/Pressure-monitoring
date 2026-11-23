<template>
  <!-- 存盘成功后的校验报告二维码弹窗：扫码查看本单 PDF 报告 -->
  <n-modal
    v-model:show="visible"
    preset="card"
    title="校验报告二维码"
    :style="{ width: '380px' }"
    :mask-closable="true"
  >
    <div class="qr-body">
      <div class="qr-img-wrap">
        <img v-if="qrImgUrl" :src="qrImgUrl" alt="报告二维码" />
      </div>
      <p class="qr-tip">手机扫码查看本单校验报告（PDF）</p>
      <p class="qr-code">检验编号：{{ orderCode }}</p>
      <n-button size="small" tag="a" :href="reportUrl" target="_blank" secondary>
        在浏览器打开报告预览
      </n-button>
    </div>
  </n-modal>
</template>

<script setup>
import { ref, computed } from 'vue'
import { NModal, NButton } from 'naive-ui'

const visible = ref(false)
const reportUrl = ref('')
const orderCode = ref('')

// 二维码图：报告链接 + qr=1 参数（report.php 直接输出 PNG）
const qrImgUrl = computed(() => {
  if (!reportUrl.value) return ''
  return reportUrl.value + (reportUrl.value.includes('?') ? '&' : '?') + 'qr=1'
})

/** 存盘成功后调用：传入后端返回的报告地址与检验编号 */
function open(url, code) {
  reportUrl.value = url || ''
  orderCode.value = code || ''
  visible.value = true
}

defineExpose({ open })
</script>

<style scoped>
.qr-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 6px 0 2px;
}
.qr-img-wrap {
  width: 200px;
  height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  background: #fff;
}
.qr-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.qr-tip {
  margin: 4px 0 0;
  font-size: 14px;
  color: #333;
}
.qr-code {
  margin: 0;
  font-size: 13px;
  color: #86909c;
}
</style>
