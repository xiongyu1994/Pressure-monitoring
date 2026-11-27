<template>
  <div class="monitor-container">
    <!-- 顶部操作栏 -->
    <!-- <div class="header">
      <h2>压力实时监控系统</h2>
      <div class="address-switcher" data-html2canvas-ignore="true">
        <span>当前设备：</span>
        <button 
          v-for="addr in [1, 2, 3]" 
          :key="addr"
          class="addr-btn"
          :class="{ active: currentAddress === addr }"
          @click="switchAddress(addr)"
        >
          地址 {{ addr }}
        </button>
      </div>
      
    </div> -->
    <!-- <div class="actions">
        <button 
          class="action-btn calibrate-btn" 
          @click="handleCalibrate"
          :disabled="isCalibrating"
          data-html2canvas-ignore="true"
        >
          {{ isCalibrating ? '⏳ 校准中...' : '🎯 零点校准' }}
        </button>
        <button 
          class="action-btn pause-btn" 
          :class="{ 'is-paused': isPaused }" 
          @click="togglePause"
          data-html2canvas-ignore="true"
        >
          {{ isPaused ? '▶ 恢复获取数据' : '⏸ 暂停获取数据' }}
        </button>
        
        <button 
          class="action-btn export-btn" 
          @click="exportToPDF" 
          :disabled="isExporting"
          data-html2canvas-ignore="true"
        >
          {{ isExporting ? '生成中...' : '📄 导出 PDF 报告' }}
        </button>
      </div> -->
    

    <!-- 降压密封模式：顶部操作条 -->
    <div v-if="mode === 'seal'" class="seal-top">
      <div class="seal-live">
        <span class="live-label">实时压力MPa</span>
        <span class="live-val">{{ displayPressure }}</span>
      </div>
      <div class="seal-target">密封试验压力：{{ fmt(task?.tightnessPress) }}</div>
      <n-button type="primary" class="seal-start-btn" @click="toggleSeal">{{ sealRunning ? '停止' : '开始' }}</n-button>
      <div class="seal-rate">降压速率：{{ rateText }} MPa/s</div>
      <div class="seal-inspector">
        <span class="inspector-label">校验员</span>
        <span class="inspector-name">{{ auth.displayName || auth.username || '--' }}</span>
      </div>
    </div>

    <div class="export-area" ref="exportAreaRef">
      <!-- 顶部操作条（整定压力模式，与校验台软件一致）：橙色实时压力块 + 升压速率 + 抓取进度 -->
      <div v-if="mode === 'setPressure'" class="live-top">
        <div class="live-badge">
          <span class="live-label">实时压力MPa</span>
          <span class="live-val">{{ displayPressure }}</span>
        </div>
        <span class="rise-rate">升压速率：{{ riseRateText }} MPa/s</span>
        <span v-if="curveProgressText" class="curve-progress">{{ curveProgressText }}</span>
        <span v-if="isPaused && !isExporting" class="live-paused">(已暂停)</span>
      </div>
      <!-- 其他模式（任务栏/预览/评论/设置）：沿用原「当前压力」标题 -->
      <n-space v-else-if="mode !== 'seal'" align="center">
       <h3 style="color:#000">当前压力 (MPa) <span v-if="isPaused && !isExporting">(已暂停)</span></h3>
       <p style="color:#2b5aa5;font-size:24px;font-weight: bold;">{{ displayPressure }}</p>
      </n-space>
      <!-- <div>当前压力 (MPa) <span v-if="isPaused && !isExporting">(已暂停)</span></div>
      <div class="val">{{ displayPressure }}</div> -->
     
      <!-- <div class="panel">
        <div class="card" :class="{ alarm: isAlarm }">
          <div>当前压力 (MPa) <span v-if="isPaused && !isExporting">(已暂停)</span></div>
          <div class="val">{{ displayPressure }}</div>
        </div>
        <div class="card" :class="{ alarm: isAlarm }">
          <div>设备状态</div>
          <div class="val">
            {{ (isPaused && !isExporting) ? '画面已冻结' : (isAlarm ? alarmMsg : '正常') }}
          </div>
        </div>
        <div class="card">
          <div>报告生成时间</div>
          <div class="val time-val">{{ currentTime }}</div>
        </div>
      </div> -->

      <!-- 图表容器 + 右侧安全阀信息面板 -->
      <div class="chart-row">
        <div ref="chartRef" class="chart-box"></div>

        <!-- 已开始整定（有任务）即显示信息面板；降压密封模式有独立的上下操作条，不显示面板 -->
        <aside v-if="task && mode !== 'seal'" class="info-panel">
          <div class="panel-title">安全阀信息</div>
          <div class="info-rows">
            <div class="info-row"><span class="label">校验编号</span><span class="value">{{ task.orderCode || '--' }}</span></div>
            <div class="info-row"><span class="label">公称通径 (mm)</span><span class="value">{{ fmt(task.diameterNominal) }}</span></div>
            <div class="info-row"><span class="label">要求整定压力 (MPa)</span><span class="value">{{ fmt(task.setPress) }}</span></div>
            <div class="info-row"><span class="label">密封压力 (MPa)</span><span class="value">{{ fmt(task.tightnessPress) }}</span></div>
          </div>

          <div class="panel-section">整定压力合格范围 (MPa)</div>
          <div class="range-value">{{ qualifiedRange }}</div>

          <div class="panel-section">推荐压力表量程 (MPa)</div>
          <div class="gauge-rows">
            <div class="info-row"><span class="label">推荐量程</span><span class="value">{{ gaugeRange }}</span></div>
            <div class="info-row"><span class="label">安装通道</span><span class="value">第 {{ effectiveChannelNo }} 通道</span></div>
          </div>

          <div class="panel-section">适用校验座及夹紧力</div>
          <div
            v-for="seat in seatOptions"
            :key="seat.name"
            class="seat-row"
            :class="{ active: seat.applicable }"
          >
            <span class="seat-name">{{ seat.name }}</span>
            <span class="seat-force">夹紧力要求：{{ seat.force }} MPa</span>
          </div>
        </aside>
      </div>

      <!-- 报告底部信息与二维码区域 -->
      <!-- <div class="report-footer">
        <div class="qr-box">
          <img v-if="qrCodeUrl" :src="qrCodeUrl" alt="二维码" class="qr-img" />
          <p>扫码查看设备详情</p>
        </div>
        <div class="footer-text">
          <p>系统名称：压力智能监控平台</p>
          <p>设备编号：PRESSURE-DEV-001</p>
          <p>生成时间：{{ currentTime }}</p>
        </div>
      </div> -->
    </div>

    <!-- 降压密封模式：底部统计条 -->
    <div v-if="mode === 'seal'" class="seal-bottom">
      <div class="sb-item">
        <div class="sb-label">开始压力<span class="sb-unit">MPa</span></div>
        <div class="sb-val">{{ sealStartText }}</div>
      </div>
      <div class="sb-item">
        <div class="sb-label">密封时间</div>
        <div class="sb-val">{{ sealTimeText }}</div>
      </div>
      <div class="sb-item">
        <div class="sb-label sb-drop">压降<span class="sb-unit">MPa</span></div>
        <div class="sb-val">{{ sealDropText }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed, watch, watchEffect } from 'vue'
import * as echarts from 'echarts'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'



// 当前选中的传感器地址（Modbus 从机 ID），随生效量程档位联动：量程 1~5 → 地址 1~5
const currentAddress = ref(2)

// ================= 状态定义 =================
const wsUrl = 'ws://localhost:8080' 
const MAX_POINTS = 100
const PRESSURE_MAX = 55
// Y 轴自适应：压力接近 0 时 Y 轴固定 -0.2 ~ 1，曲线落在刚离开底轴的位置（约 1/6 高度）
const NEAR_ZERO_THRESHOLD = 1
const Y_MIN_NEGATIVE = -0.2
const NEAR_ZERO_AXIS_MAX = 1 

const chartRef = ref(null)
const exportAreaRef = ref(null)
let chartInstance = null
let wsInstance = null
let reconnectTimer = null
let resizeObserver = null

// ================= 安全阀信息面板（选中任务后显示） =================
const props = defineProps({
  // TaskListModal「开始整定」传出的整条任务行（/c/task/list 数据）
  task: { type: Object, default: null },
  // 页面模式：'' 常规整定 | 'seal' 降压密封
  mode: { type: String, default: '' }
})

import { useAuthStore } from '@/store/useAuthStore'
const auth = useAuthStore()

// 数值展示：空值显示 --
const fmt = (val) => (val === null || val === undefined || val === '' ? '--' : val)

// 整定压力合格范围：整定压力 ±3%（GB/T 12243 惯例，与校验台软件一致，可按需调整）
const qualifiedRange = computed(() => {
  const p = Number(props.task?.setPress)
  if (!Number.isFinite(p) || p <= 0) return '--'
  return `${(p * 0.97).toFixed(3)} ~ ${(p * 1.03).toFixed(3)}`
})

// 合格范围数值边界
const qualifiedLow = computed(() => {
  const p = Number(props.task?.setPress)
  return Number.isFinite(p) && p > 0 ? p * 0.97 : null
})
const qualifiedHigh = computed(() => {
  const p = Number(props.task?.setPress)
  return Number.isFinite(p) && p > 0 ? p * 1.03 : null
})

// ================= 整定压力判定 =================
const emit = defineEmits(['peak-change', 'curves-change', 'seal-finished'])

// 整定压力 = 曲线一段时间内压力的最大值（当前任务累计峰值，任务切换或重新校验时清零）
const peakPressure = ref(null)

// 判定结果：峰值超出合格范围上限 → fail（不合格）；落在范围内 → pass（合格）；未达下限或无数据 → none（待判定）
const verdict = computed(() => {
  const peak = peakPressure.value
  const low = qualifiedLow.value
  const high = qualifiedHigh.value
  if (peak === null || low === null) return 'none'
  if (peak > high) return 'fail'
  if (peak >= low) return 'pass'
  return 'none'
})

// 峰值/判定结果上报给 Home（底部按钮条染色显示）
watchEffect(() => {
  emit('peak-change', { peak: peakPressure.value, verdict: verdict.value })
})

// ================= 曲线记录抓取 =================
// 抓取规则（操作设置「记录」双阈值，阈值基准 = 当前校验编号的整定压力 task.setPress）：
//   实时压力升过「开始」阈值（如 70% → 0.7MPa）→ 起录并跟踪峰值（峰值自然达到整定压力附近）
//   → 压力回落跌破「结束」阈值（如 50% → 0.5MPa）→ 完成一次抓取（峰值居中、铺满 0~100）
//   每个校验单号总共抓取 3 次；抓取纯后台进行，不打断实时曲线。
// 「开始/结束」均支持 %（按整定压力折算）或 MPa（直接值）；结束阈值应低于开始阈值。
import { useSettingsStore, RANGE_CHANNELS, resolveEffectiveChannel } from '@/store/useSettingsStore'
import { dialog, message } from '@/utils/feedback'
const settingsStore = useSettingsStore()

const CURVE_COUNT = 3   // 每个校验单号总共抓取 3 次曲线记录
const REC_CENTER = 50   // 峰值在 0~100 显示缓冲区中的居中位置

const capturePhase = ref('idle') // idle 等待升压过「开始」阈值 | capturing 已起录等回落到「结束」阈值 | done 已抓满
const curves = ref([])           // 当前校验单号已抓取的曲线记录（1~3 条）
// 注意：抓取完全在后台进行，图表始终显示实时扫描曲线，不做任何切换/清屏，
// 抓到的记录只存入 curves 供「预览」弹窗展示，实时曲线走势不受抓取影响。

let sampleLog = []          // 采样日志 {t, p}：滚动保留，起录时回溯窗口起点
let pendingStartTime = 0    // 本次窗口起点（上穿「开始」阈值的时刻）
let recSamples = []         // 本次记录的窗口采样
let recPeakIdx = -1         // 峰值在窗口采样中的序号（用于居中）

// 抓取阈值：「%」按当前校验编号的整定压力（任务设定值）折算；「MPa」为直接值。
// 返回 null 表示阈值无效（值非法或整定压力缺失），此时不抓取。
const captureThreshold = (kind) => {
  const r = settingsStore.record
  const v = Number(kind === 'start' ? r.startValue : r.endValue)
  const unit = kind === 'start' ? r.startUnit : r.endUnit
  if (!Number.isFinite(v) || v <= 0) return null
  if (unit === 'MPa') return v
  const sp = Number(props.task?.setPress)
  if (!Number.isFinite(sp) || sp <= 0) return null
  return sp * v / 100
}

// 把本次记录的采样拉伸重采样进 0~100 显示缓冲区：曲线铺满整个横轴不断开，峰值对齐中央位置。
// 左段（起录→峰值）映射到 0~50，右段（峰值→结束）映射到 50~100，段内按比例线性插值。
const buildCenteredCurve = () => {
  const out = new Array(BUFFER_LEN).fill(null)
  const n = recSamples.length
  if (!n) return out
  const peakIdx = Math.min(Math.max(recPeakIdx, 0), n - 1)
  for (let slot = 0; slot <= MAX_POINTS; slot++) {
    let idx
    if (slot <= REC_CENTER) {
      idx = peakIdx === 0 ? 0 : (slot / REC_CENTER) * peakIdx
    } else {
      const rightLen = n - 1 - peakIdx
      idx = rightLen <= 0 ? n - 1 : peakIdx + ((slot - REC_CENTER) / (MAX_POINTS - REC_CENTER)) * rightLen
    }
    const lo = Math.floor(idx)
    const hi = Math.ceil(idx)
    const v = lo === hi ? recSamples[lo] : recSamples[lo] + (recSamples[hi] - recSamples[lo]) * (idx - lo)
    out[slot] = Math.round(v * 1000) / 1000
  }
  return out
}

// 完成一次抓取：窗口采样拉伸铺满 0~100（峰值居中），存入该单号的记录列表。
// 不切换图表——实时扫描曲线继续跑，记录数据仅供预览弹窗使用。
const finishRecord = () => {
  // 窗口采样：起点 → 当前（含峰值后段），峰值序号取窗口内最大值位置
  recSamples = sampleLog.filter((s) => s.t >= pendingStartTime).map((s) => s.p)
  if (!recSamples.length) return
  recPeakIdx = recSamples.reduce((mi, p, i) => (p > recSamples[mi] ? i : mi), 0)
  const recPeak = recSamples[recPeakIdx]
  const points = buildCenteredCurve()
  const endTime = Date.now()
  const dur = Math.max((endTime - pendingStartTime) / 1000, 0)
  curves.value = [...curves.value, {
    no: curves.value.length + 1,              // 第几次曲线记录（1~3）
    orderCode: props.task?.orderCode || '',   // 校验编号
    peak: recPeak,                            // 本次峰值
    points,                                   // 峰值居中、铺满全宽的曲线数据（0~100）
    startTime: pendingStartTime,
    endTime,
    dur: Math.round(dur * 10) / 10            // 记录时长（秒），预览/存盘 X 轴用
  }]
  emit('curves-change', { orderCode: props.task?.orderCode, curves: curves.value })
  capturePhase.value = curves.value.length >= CURVE_COUNT ? 'done' : 'idle'
  // 结束阈值低于开始阈值：完成时压力已低于开始阈值，下一次升压穿过开始阈值才会再抓
}

// 每个压力采样驱动抓取状态机：升过「开始」阈值起录，跌破「结束」阈值完成一次抓取
const processCapture = (rawPressure) => {
  if (!props.task || props.mode !== 'setPressure') return
  if (capturePhase.value === 'done') return
  const now = Date.now()
  sampleLog.push({ t: now, p: rawPressure })
  if (sampleLog.length > 1200) sampleLog.splice(0, sampleLog.length - 1200)

  // 已起录：等待压力回落到「结束」阈值 → 完成一次抓取
  if (capturePhase.value === 'capturing') {
    const endTh = captureThreshold('end')
    if (endTh !== null && rawPressure <= endTh) finishRecord()
    return
  }

  // 等待抓取：实时压力上穿「开始」阈值 → 起录（窗口起点回溯到日志中最后一个低于阈值的采样之后）
  const startTh = captureThreshold('start')
  if (startTh !== null && rawPressure >= startTh) {
    let startTime = now
    for (let i = sampleLog.length - 1; i >= 0; i--) {
      if (sampleLog[i].p < startTh) {
        startTime = sampleLog[Math.min(i + 1, sampleLog.length - 1)].t
        break
      }
      if (i === 0) startTime = sampleLog[0].t // 缓冲区内一直高于阈值，取最早一条
    }
    pendingStartTime = startTime
    capturePhase.value = 'capturing'
  }
}

// 「重新校验」勾选删除后调用：删掉指定次数的曲线记录，剩余记录重新编号，
// 并恢复抓取状态机——自动继续抓取补齐，直到该单号重新满 CURVE_COUNT 条（全删则重新抓 3 次）
const deleteCurves = (nos) => {
  const del = new Set(nos)
  if (!del.size) return
  curves.value = curves.value
    .filter((c) => !del.has(c.no))
    .map((c, i) => ({ ...c, no: i + 1 })) // 重新编号：删除第一次后，原第二/三次变为第一/二次
  emit('curves-change', { orderCode: props.task?.orderCode, curves: curves.value })
  // 恢复抓取：回到等待升压状态，压力重新升过「开始」阈值并回落到「结束」阈值后补抓下一条
  capturePhase.value = 'idle'
}

// 进度提示文案
const curveProgressText = computed(() => {
  if (!props.task || props.mode !== 'setPressure') return ''
  if (curves.value.length >= CURVE_COUNT) return `曲线记录已完成 ${CURVE_COUNT} 次`
  const next = curves.value.length + 1
  if (capturePhase.value === 'capturing') {
    const endTh = captureThreshold('end')
    return `曲线记录：第 ${next} 次记录中（等待降压到 ${endTh !== null ? endTh.toFixed(2) + ' MPa' : '结束阈值'}）`
  }
  const startTh = captureThreshold('start')
  return `曲线记录：等待第 ${next} 次抓取（升压到 ${startTh !== null ? startTh.toFixed(2) + ' MPa' : '开始阈值'}起录）`
})

// 切换任务：该单号的曲线记录清零重新抓取
watch(() => props.task, () => {
  curves.value = []
  capturePhase.value = 'idle'
  sampleLog = []
})
// 切走整定模式：取消进行中的抓取（已抓取完成的曲线保留）
watch(() => props.mode, (m) => {
  if (m !== 'setPressure' && capturePhase.value === 'capturing') {
    capturePhase.value = 'idle'
  }
})

// 任务切换时清零峰值，重新判定（同时清空扫描缓冲区，Y 轴棘轮与新任务数据一起重新起步）
watch(() => props.task, (t) => {
  peakPressure.value = null
  sessionMaxPressure.value = null
  chartBuffer.fill(null)
  samplePos = 0
  resetYAxis()
  // 选中校验单 → 按该单生效量程档位切换传感器地址（默认地址 2，无单不切）
  if (t) syncSensorAddress(effectiveChannelNo.value)
})

// 供「重新校验」调用：清零峰值重新记录（同时清空扫描缓冲区，Y 轴棘轮重新起步）
const resetPeak = () => {
  peakPressure.value = null
  sessionMaxPressure.value = null
  chartBuffer.fill(null)
  samplePos = 0
  resetYAxis()
}


// ================= 降压密封模式 =================
const sealRunning = ref(false)          // 密封试验进行中
const sealStartPressure = ref(null)     // 开始压力（点开始时的实时压力）
const sealStartAt = ref(0)              // 开始时间戳
const sealElapsed = ref(0)              // 密封时间（秒）
const pressureRate = ref(0)             // 降压速率 MPa/s（滑动平滑）
let ratePrevPressure = null             // 上一采样点压力
let ratePrevTime = 0                    // 上一采样点时间
let sealTimer = null

// 开始/停止密封试验
const toggleSeal = () => {
  if (!sealRunning.value) {
    sealStartPressure.value = pressure.value ?? 0
    sealStartAt.value = Date.now()
    sealElapsed.value = 0
    sealRunning.value = true
    sealTimer = setInterval(() => {
      sealElapsed.value = (Date.now() - sealStartAt.value) / 1000
      // 密封定时时间到（操作设置里的密封定时）→ 自动结束试验并上报（工作流解锁「填写评论」）
      if (sealElapsed.value >= settingsStore.sealTime) {
        stopSeal(false)
        window.$message?.success('密封试验时间到，试验结束')
      }
    }, 500)
  } else {
    stopSeal(false)
  }
}

const stopSeal = (reset = true) => {
  const wasRunning = sealRunning.value
  sealRunning.value = false
  if (sealTimer) { clearInterval(sealTimer); sealTimer = null }
  if (reset) {
    sealStartPressure.value = null
    sealElapsed.value = 0
    pressureRate.value = 0
    ratePrevPressure = null
  } else if (wasRunning) {
    // 密封试验实际运行后结束（定时到自动停或手动停止）→ 上报结束，主页面解锁「填写评论」
    emit('seal-finished')
  }
}

// 模式切走或任务切换时复位密封试验
watch(() => props.mode, (m) => { if (m !== 'seal') stopSeal(true) })
watch(() => props.task, () => { stopSeal(true) })

// 开始压力
const sealStartText = computed(() => sealStartPressure.value === null ? '--' : sealStartPressure.value.toFixed(2))
// 密封时间：分'秒
const sealTimeText = computed(() => {
  const total = Math.floor(sealElapsed.value)
  return `${Math.floor(total / 60)}'${total % 60}`
})
// 压降 = 开始压力 - 当前压力
const sealDropText = computed(() => {
  if (sealStartPressure.value === null || pressure.value === null) return '--'
  const drop = sealStartPressure.value - pressure.value
  return (drop >= 0 ? drop : 0).toFixed(2)
})
// 降压速率：带符号两位小数
const rateText = computed(() => {
  const r = pressureRate.value
  return `${r >= 0 ? '+' : ''}${r.toFixed(2)}`
})

// 升压速率（整定压力模式）：复用平滑后的压力变化率，升压时为正值，降压时归零显示
const riseRateText = computed(() => Math.max(pressureRate.value, 0).toFixed(2))

// 生效量程档位序号（1~5）：统一使用 store 的选档规则（手动→所选档位；自动→按压力级别范围选最小覆盖档）
const effectiveChannelNo = computed(() =>
  resolveEffectiveChannel(settingsStore.autoRange, settingsStore.rangeChannel, props.task?.pressClassRangeMax)
)

// Y 轴上限（量程值 MPa）：由生效量程档位决定；档位无效时返回 null，Y 轴上限自适应
const fixedRangeMax = computed(() => {
  const ch = RANGE_CHANNELS.find((c) => c.no === effectiveChannelNo.value)
  return ch ? ch.value : null
})

// ================= 传感器地址联动（量程档位 → Modbus 从机 ID）=================
// 量程 1(1.6MPa)/2(4MPa)/3(10MPa)/4(16MPa)/5(60MPa) 各接一只传感器，从机地址 = 量程档位号。
// 生效档位变化（任务切换自动选档 / 操作设置手动换档）时自动切换地址并清空曲线缓冲。
const syncSensorAddress = (addr) => {
  const no = Number(addr)
  if (!Number.isFinite(no) || no < 1 || no > 5 || no === currentAddress.value) return
  currentAddress.value = no
  if (wsInstance && wsInstance.readyState === WebSocket.OPEN) {
    // 后端 client.setID(newAddr)：切换 Modbus 轮询从机到对应量程的传感器
    wsInstance.send(JSON.stringify({ action: 'switchAddress', address: no }))
  }
  // 换传感器后旧数据与新量程不符，清空扫描缓冲区从零开始
  chartBuffer.fill(null)
  samplePos = 0
  if (chartInstance) {
    chartInstance.setOption({
      xAxis: { data: Array.from({ length: BUFFER_LEN }, (_, i) => i) },
      series: [{ data: chartBuffer }]
    })
  }
}
// 默认传感器地址保持 2；仅在有整定校验单（任务选中）时按生效量程档位切换地址
watch(effectiveChannelNo, (no) => {
  if (!props.task) return // 无校验单不切换，保持默认地址
  syncSensorAddress(no)
})

// 本次校验以来的压力最大值（只升不降的棘轮值）：整定压力参考用。
// 重新校验 / 切换任务时复位，避免上一单的大压力撑住本单的 Y 轴。
const sessionMaxPressure = ref(null)

// 构造 Y 轴双轴配置（仿压力表盘刻度样式）：
//   主轴：标注间隔 labelStep（默认 0.2 MPa；跨度大时按 0.2 的整数倍放大避免标签重叠）
//   副轴：每个标注格之间固定 5 个小刻度（小格 = labelStep ÷ 5），无标签、无网格
const MAJOR_TICK_STEP = 0.2  // 基础刻度间隔（MPa）
const MINOR_PER_MAJOR = 5    // 每个标注格之间的小刻度数
const buildYAxisPair = (minVal, maxVal, labelStep = MAJOR_TICK_STEP) => {
  const majorInterval = labelStep
  const minorInterval = majorInterval / MINOR_PER_MAJOR
  // 标签小数位按标注间隔自适应，最多 2 位（0.2 → 1 位，1 → 0 位）
  const stepStr = String(majorInterval)
  const dot = stepStr.indexOf('.')
  const decimals = dot === -1 ? 0 : Math.min(stepStr.length - dot - 1, 2)
  const major = {
    type: 'value',
    name: '压力(MPa)',
    nameLocation: 'middle',
    nameGap: 45,
    nameTextStyle: { color: '#00FF00', fontSize: 14 },
    position: 'left',
    min: minVal,
    max: maxVal,
    interval: majorInterval,
    axisLine: { show: true, lineStyle: { color: '#00FF00', width: 1 } },
    axisTick: { show: true, inside: true, length: 6, lineStyle: { color: '#00FF00' } },
    axisLabel: { color: '#00FF00', formatter: (v) => v.toFixed(decimals) },
    splitLine: { show: true, lineStyle: { color: '#00FF00', type: 'solid', opacity: 0.3 } }
  }
  const minor = {
    type: 'value',
    position: 'left', // 与主轴同侧：小刻度画在最左边
    min: minVal,
    max: maxVal,
    interval: minorInterval, // 每个主刻度格之间 5 个小刻度
    axisLine: { show: false },
    axisTick: { show: true, inside: true, length: 3, lineStyle: { color: '#00FF00' } },
    axisLabel: { show: false },
    splitLine: { show: false }
  }
  return [major, minor]
}

// 推荐压力表量程：取标准量程序列中最小的 ≥ 整定压力×2 的量程
const GAUGE_RANGES = [0.4, 0.6, 1, 1.6, 2.5, 4, 6, 10, 16, 25, 40, 60]
// 推荐压力表量程：与当前生效的量程档位一致（和 Y 轴上限同一条规则）
// 自动量程 → 按任务压力级别范围选档（0.50~0.70 → 0 ~ 1.6）；手动量程 → 所选档位（量程2 → 0 ~ 4）
// 无生效档位时退回“整定压力×2 选最小覆盖档”的规则
const gaugeRange = computed(() => {
  const eff = fixedRangeMax.value
  if (eff !== null) return `0 ~ ${eff}`
  const p = Number(props.task?.setPress)
  if (!Number.isFinite(p) || p <= 0) return '--'
  const need = p * 2
  const found = GAUGE_RANGES.find((r) => r >= need)
  return `0 ~ ${found ?? GAUGE_RANGES[GAUGE_RANGES.length - 1]}`
})

// 校验座分类与夹紧力要求（与校验台软件一致）：按流道直径 seatSize 判定适用座
const SEAT_RULES = [
  { name: '小口径座', force: '1.00', max: 20 },
  { name: '中口径座', force: '0.50', max: 50 },
  { name: '大口径座', force: '4.00', max: Infinity }
]
const seatOptions = computed(() => {
  const s = Number(props.task?.seatSize)
  const idx = Number.isFinite(s)
    ? SEAT_RULES.findIndex((r) => s <= r.max)
    : -1
  return SEAT_RULES.map((r, i) => ({ ...r, applicable: i === idx }))
})

// 压力相关数据
const pressure = ref(null)
const isAlarm = ref(false)
const alarmMsg = ref('')
const currentTime = ref(new Date().toLocaleString())
const isExporting = ref(false) 
const isPaused = ref(false) 
const qrCodeUrl = ref('') 

// ⚠️ 新增：校准状态
const isCalibrating = ref(false)

// 格式化压力显示
const displayPressure = computed(() => pressure.value !== null ? pressure.value.toFixed(2) : '--')

const timeData = []
const pressureData = []
// ================= 示波器扫描式绘图缓冲区 =================
// 横坐标固定 0~100：曲线从 0 画到 100 后，清空旧曲线、从 0 的位置重新开始绘制。
// 未画到的位置为 null（不绘制），因此曲线从左往右生长。
const BUFFER_LEN = MAX_POINTS + 1        // 0~100 共 101 个位置
const chartBuffer = new Array(BUFFER_LEN).fill(null)
let samplePos = 0                        // 下一个写入位置（= 当前横坐标）

// ================= Y 轴（0 基线 + 峰值棘轮）=================
// 与校验台软件一致：下界 0，上界 = 本次校验最高压力 × 1.05（0.01 网格平滑跟随），只升不降。
// 任务切换 / 重新校验时复位，避免上一单的大压力撑住本单 Y 轴。
const Y_HEADROOM = 1.05   // 峰值上方留白 5%
let yAxisMax = NEAR_ZERO_AXIS_MAX   // 当前上界（棘轮值）
let yAxisMin = 0                    // 当前下界（正常 0）
let yAxisSig = ''                   // 当前轴范围签名，变化时才重设 option

const resetYAxis = () => {
  yAxisMax = NEAR_ZERO_AXIS_MAX
  yAxisMin = 0
  yAxisSig = ''
  if (chartInstance) {
    chartInstance.setOption({ yAxis: buildYAxisPair(0, NEAR_ZERO_AXIS_MAX, NEAR_ZERO_AXIS_MAX / 5) })
  }
}



// 切换地址的方法
const switchAddress = (addr) => {
  if (currentAddress.value === addr) return // 如果点的还是当前地址，不处理
  
  if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
    message.warning('WebSocket 未连接，无法切换！')
    return
  }

  // 更新当前地址
  currentAddress.value = addr
  
  // 发送指令给后端
  wsInstance.send(JSON.stringify({ action: 'switchAddress', address: addr }))
  
  // 清空当前图表数据，避免不同量程的数据混在一起
  timeData.length = 0
  pressureData.length = 0
  chartBuffer.fill(null) // 清空扫描缓冲区，从 0 重新开始绘制
  samplePos = 0
  if (chartInstance) {
    chartInstance.setOption({ xAxis: { data: Array.from({ length: BUFFER_LEN }, (_, i) => i) }, series: [{ data: chartBuffer }] })
  }
}

// ================= 零点校准处理逻辑 =================
const handleCalibrate = () => {
  if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
    message.warning('WebSocket 未连接，无法发送校准指令')
    return
  }

  // 二次确认，防止误触：传感器必须未受压（空载/通大气），否则校准后数据将严重偏差
  dialog.warning({
    title: '零点校准',
    content: '确认执行零点校准吗？请务必确保当前传感器未受压（空载/通大气状态），否则校准后数据将严重偏差！',
    positiveText: '开始校准',
    negativeText: '取消',
    onPositiveClick: () => {
      isCalibrating.value = true
      // 发送指令给 Node.js 后端
      wsInstance.send(JSON.stringify({ action: 'zeroCalibrate' }))
      // 超时兜底：防止后端无响应时按钮一直卡住（后端返回成功/失败会提前解除）
      setTimeout(() => { isCalibrating.value = false }, 5000)
    }
  })
}

// ================= 生成二维码逻辑 =================
const generateQRCode = async () => {
  try {
    const qrContent = `https://www.baidu.com`
    qrCodeUrl.value = await QRCode.toDataURL(qrContent, {
      width: 120,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' }
    })
  } catch (err) {
    console.error('生成二维码失败:', err)
  }
}

// ================= 切换暂停状态 =================
const togglePause = () => {
  isPaused.value = !isPaused.value
}

// ================= ECharts 初始化 =================
const initChart = () => {
  if (!chartRef.value) return
  chartInstance = echarts.init(chartRef.value)
  
  const option = {
    backgroundColor: '#000000',
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'cross',
        crossStyle: { color: '#00FF00', type: 'dashed', opacity: 0.5 },
        // 十字指针在 Y 轴上的跟随标签：固定保留两位小数，避免出现 13.1951515… 这种长浮点
        label: { formatter: ({ value }) => `${Number(value).toFixed(2)}` }
      },
    },
    legend: { show: false },
    grid: { left: '60px', right: '30px', bottom: '30px', top: '30px' },
    xAxis: {


      type: 'category',
      // 👇 关键：初始化时直接把 X 轴写死为 0 到 19 的数组
      data: Array.from({ length: MAX_POINTS + 1  }, (_, i) => i),
      boundaryGap: false,
      axisLine: { onZero: false, lineStyle: { color: '#00FF00', width: 1 } },
      axisTick: {
       show: true,         // 确保显示刻度线
        inside: true,       // 刻度朝内
        alignWithLabel: true, // 让刻度线对准数字
        interval: 1,        // 👈 ECharts 语义：隔 1 个显示一个 → 落在 0,2,4,6,8,10…（间隔 2 采样点），0~10 之间 5 个小刻度，一小格 = 2s
        lineStyle: {
          color: '#00FF00',
          //length: 5 // 如果你觉得密集，可以改短一点，默认是 5
        }

      },
      axisLabel: { 
        color: '#00FF00', 
        fontSize: 12,
        interval: 9, // 每隔一个显示（0, 2, 4... 18）
      },
      splitLine: {
        show: true,          // 竖向网格线：与标签（interval 9，显示 0/10/20…）对齐形成网格
        interval: 9,         // 实测对齐：每 9 个采样点一条，正对 0/10/20/…/100 标签
        onGap: false,        // 竖线对准类目点（数字所在位置），不偏移到类目间隙
        lineStyle: { color: '#00FF00', opacity: 0.3 }
      },
      // 👇 关键：强制锁定显示范围，不管有没有数据，刻度都在
      min: 0,
      max: MAX_POINTS 
    },
    // Y 轴：0 基线下 5 等分布置（上界随峰值棘轮增长），主刻度间带小刻度（压力表盘式）
    yAxis: buildYAxisPair(0, NEAR_ZERO_AXIS_MAX, NEAR_ZERO_AXIS_MAX / 5),
    // yAxis: {
    //   type: 'value',
    //   name: '压力(MPa)',
    //   nameLocation: 'middle',
    //   nameGap: 45, 
    //   nameTextStyle: { color: '#00FF00', fontSize: 14 },
    //   // 👇 新增这两行，强制 Y 轴从 0 开始，且最大不超过 55
    //   min: 0, 
    //   max: PRESSURE_MAX, 
    //   axisLine: { show: true, lineStyle: { color: '#00FF00', width: 1 } },
    //   axisTick: { inside: true, lineStyle: { color: '#00FF00' } },
    //   axisLabel: { color: '#00FF00', formatter: (value) => value.toFixed(3) },
    //   splitLine: { show: true, lineStyle: { color: '#00FF00', type: 'solid', opacity: 0.3 } }
    // },
    animation: false, 
    series: [
      { 
        name: '压力', type: 'line', smooth: true, symbol: 'none',
        lineStyle: { color: '#FF0000', width: 2 },
        data: chartBuffer
      }
    ]
  }
  
  chartInstance.setOption(option)
  window.addEventListener('resize', handleResize)
}

const handleResize = () => {
  if (chartInstance) chartInstance.resize()
}

// ================= PDF 导出核心逻辑 =================
const exportToPDF = async () => {
  if (!exportAreaRef.value) return
  isExporting.value = true 

  try {
    await new Promise(resolve => setTimeout(resolve, 100))
    const canvas = await html2canvas(exportAreaRef.value, {
      scale: 2, useCORS: true, backgroundColor: '#f5f5f5' 
    })
    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pdfWidth = pdf.internal.pageSize.getWidth()
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width
    pdf.addImage(imgData, 'PNG', 0, 10, pdfWidth, pdfHeight)
    pdf.save(`压力监控报告_${new Date().getTime()}.pdf`)
  } catch (error) {
    console.error('导出 PDF 失败:', error)
  } finally {
    isExporting.value = false 
  }
}

// ================= 声音报警 =================
let audioCtx = null
const playBeep = () => {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.frequency.value = 800
    gain.gain.value = 0.3
    osc.start()
    osc.stop(audioCtx.currentTime + 0.4)
  } catch (e) { console.warn(e) }
}

// ================= WebSocket 逻辑 =================
const connectWs = () => {
  wsInstance = new WebSocket(wsUrl)

  // 连接建立后同步一次传感器地址（server 初始从机 ID 固定为 2，地址 ≠2 时需要补发切换）
  wsInstance.onopen = () => {
    if (wsInstance && wsInstance.readyState === WebSocket.OPEN) {
      wsInstance.send(JSON.stringify({ action: 'switchAddress', address: currentAddress.value }))
    }
  }

  wsInstance.onmessage = (ev) => {
    try {
      if (isPaused.value) return; 
      
      const d = JSON.parse(ev.data)
      // 处理后端发来的系统提示信息（包括校准状态）
      if (d.type === 'msg') {
        // 切换设备地址的提示不在前端展示（静默处理）
        if (d.message.includes('切换到设备地址')) return
        // 如果包含“完成”或“失败”，解除校准按钮的锁定状态
        if (d.message.includes('完成') || d.message.includes('失败')) {
          isCalibrating.value = false
          d.message.includes('失败') ? message.error(d.message) : message.success(d.message)
        } else {
          message.info(d.message)
        }
        return; // 系统消息不参与图表和压力数据的处理，直接返回
      }
      
      // 接收 Node.js 传来的压力数据

      let rawPressure = Number(d.pressure)
      // if (rawPressure < 0) rawPressure = 0 // 防止负压漂移


      pressure.value = rawPressure  //Number(d.pressure)

      // 累计当前任务的整定压力峰值（曲线一段时间内的最大值）
      if (peakPressure.value === null || rawPressure > peakPressure.value) {
        peakPressure.value = rawPressure
      }

      // 累计本次校验的最高压力（重新校验/切任务时复位）
      if (sessionMaxPressure.value === null || rawPressure > sessionMaxPressure.value) {
        sessionMaxPressure.value = rawPressure
      }

      // 降压速率：相邻采样点压差/时间差，滑动平均平滑（密封模式展示）
      {
        const nowT = Date.now()
        if (ratePrevPressure !== null && nowT > ratePrevTime) {
          const inst = (rawPressure - ratePrevPressure) / ((nowT - ratePrevTime) / 1000)
          pressureRate.value = pressureRate.value * 0.7 + inst * 0.3
        }
        ratePrevPressure = rawPressure
        ratePrevTime = nowT
      }

      // 曲线记录抓取状态机（按操作设置记录区间，每个校验单号抓 3 次）
      processCapture(rawPressure)

      isAlarm.value = d.warn
      alarmMsg.value = d.status
      currentTime.value = new Date().toLocaleString()
      
      if (d.warn) playBeep()

      // timeData.push(timeData.length)
      // pressureData.push(Number(d.pressure))
      // if (timeData.length > MAX_POINTS) {
      //   timeData.shift()
      //   pressureData.shift()
      // }

      // 示波器扫描式写入：曲线画到横坐标 100 后回到 0 的位置重新开始（先清空旧曲线）
      // 抓取在后台进行，不干预图表绘制，实时曲线走势始终连续
      chartBuffer[samplePos] = rawPressure
      samplePos++
      if (samplePos >= BUFFER_LEN) {
        chartBuffer.fill(null) // 一轮画满，清空旧曲线
        samplePos = 0          // 从 0 的位置重新开始
      }

      if (chartInstance) {
        // ===== Y 轴：0 基线 + 峰值棘轮 =====
        // 下界固定 0（出现负漂移才跟随下移），上界 = 本次校验最高压力 × 1.05 取整到 0.01。
        // 上界只升不降：压力回落后曲线落在下半区，压降深度一眼可见。
        // 0.01 网格：升压过程中上界随实时压力平滑抬升（压力每 +0.01 上界跟着 +0.01 级别），
        // 第一条主刻度（跨度/5）如 0.65 → 0.66 → 0.67 连续变化，不再 0.1 跳档。
        let bufMax = 0
        let bufMin = 0
        for (const v of chartBuffer) {
          if (v === null || v === undefined) continue
          if (v > bufMax) bufMax = v
          if (v < bufMin) bufMin = v
        }
        // 上界：新峰值 × 1.05 超过当前上界时才扩展（0.01 网格，平滑跟随且天然防抖）
        const targetMax = Math.max(bufMax * Y_HEADROOM, NEAR_ZERO_AXIS_MAX)
        if (targetMax > yAxisMax) {
          yAxisMax = Math.round(Math.ceil(targetMax * 100 - 1e-9)) / 100
        }
        // 下界：小幅负漂移（>-0.05）忽略不计；明显负压时按最低点留余量下移（同样只降不升）
        if (bufMin < -0.05) {
          const targetMin = Math.floor(bufMin * Y_HEADROOM * 10) / 10
          if (targetMin < yAxisMin) yAxisMin = targetMin
        }
        // 轴范围变化时才重设 yAxis（曲线数据每帧都要刷）
        const ySig = `${yAxisMin}|${yAxisMax}`
        const span = yAxisMax - yAxisMin
        // 5 等分（与校验台一致：上界、下界之间 5 个标注格，格内 5 个小刻度）
        const labelStep = Math.round((span / 5) * 1000) / 1000
        const yOption = ySig !== yAxisSig ? { yAxis: buildYAxisPair(yAxisMin, yAxisMax, labelStep) } : {}
        if (ySig !== yAxisSig) yAxisSig = ySig
        chartInstance.setOption({
          xAxis: { data: Array.from({ length: BUFFER_LEN }, (_, i) => i) },
          ...yOption,
          series: [{
            name: '压力', type: 'line', smooth: true, symbol: 'none',
            lineStyle: { color: '#FF0000', width: 2 },
            data: chartBuffer
          }]
        }, { replaceMerge: ['series'] })
      }
    } catch (error) { console.error("解析数据失败:", error) }
  }

  wsInstance.onclose = () => {
    pressure.value = null; 
    isAlarm.value = true; 
    alarmMsg.value = 'WebSocket 连接断开'
    reconnectTimer = setTimeout(connectWs, 2000)
  }
}

defineExpose({ resetPeak, deleteCurves, handleCalibrate })

onMounted(() => {
  initChart()
  connectWs()
  // 传感器地址默认保持 2；选中整定校验单后由 watch(effectiveChannelNo) 按档位切换
  generateQRCode()
  // 图表高度改为 flex 自适应后，监听容器尺寸变化自动重绘
  if (typeof ResizeObserver !== 'undefined' && chartRef.value) {
    resizeObserver = new ResizeObserver(() => handleResize())
    resizeObserver.observe(chartRef.value)
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null }
  if (wsInstance) { wsInstance.close(); wsInstance = null }
  if (reconnectTimer) clearTimeout(reconnectTimer)
  if (chartInstance) { chartInstance.dispose(); chartInstance = null }
  if (sealTimer) { clearInterval(sealTimer); sealTimer = null }
})

</script>

<style scoped lang="scss">
.monitor-container {
  flex: 1;              /* 由 Home 的 flex 布局撑满剩余高度 */
  min-height: 0;
  display: flex;
  flex-direction: column;
  font-family: system-ui;
  background: #eee;
  box-sizing: border-box;
  overflow: hidden;
}
.header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
h2 {color:#000}
.actions { display: flex; gap: 10px; }
.action-btn { padding: 10px 20px; border: none; border-radius: 6px; cursor: pointer; font-size: 16px; font-weight: bold; transition: all 0.3s; color: white; }

/* ⚠️ 新增：校准按钮的样式 */
.calibrate-btn { background-color: #722ed1; }
.calibrate-btn:hover { background-color: #9254de; }
.calibrate-btn:disabled { background-color: #d3adf7; cursor: not-allowed; }

.pause-btn { background-color: #faad14; }
.pause-btn:hover { background-color: #ffc53d; }
.pause-btn.is-paused { background-color: #52c41a; }
.pause-btn.is-paused:hover { background-color: #73d13d; }
.export-btn { background-color: #1890ff; }
.export-btn:hover { background-color: #40a9ff; }
.export-btn:disabled { background-color: #ccc; cursor: not-allowed; }
.export-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #eee;
  padding: 10px;
  box-sizing: border-box;
}

/* 卡片样式 */
.panel { display: flex; gap: 20px; margin-bottom: 20px;color:gray; }
.card { padding: 16px; border: 1px solid #eee; background: #fff; border-radius: 8px; min-width: 160px; transition: all 0.3s ease; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
.card.alarm { background: #ff4d4f; color: #fff; border-color: #ff4d4f; animation: flash 1s infinite alternate; }
.val { font-size: 32px; font-weight: bold; margin-top: 8px; }
.time-val { font-size: 16px; margin-top: 14px; }

/* 图表容器：占满剩余高度，随窗口自适应 */
/* ================= 降压密封模式 ================= */
/* 顶部操作条（整定压力模式）：橙色实时压力块 + 速率 + 抓取进度 */
.live-top {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 4px 2px 8px;
}

.live-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #f5962a;
  color: #fff;
  border-radius: 6px;
  padding: 5px 16px;
  min-width: 240px;

  .live-label { font-size: 17px; font-weight: 600; }
  .live-val { font-size: 24px; font-weight: 700; letter-spacing: 1px; }
}

.live-paused {
  color: #f5222d;
  font-size: 14px;
  font-weight: 600;
}

/* 顶部操作条 */
.seal-top {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 6px 10px;
  background: #fff;
  border: 1px solid #c3cede;
  border-radius: 8px;
  margin-bottom: 6px;
}

.seal-live {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #f59a23;
  color: #fff;
  border-radius: 6px;
  padding: 5px 14px;

  .live-label { font-size: 15px; font-weight: 600; }
  .live-val { font-size: 22px; font-weight: 700; letter-spacing: 1px; }
}

.seal-target {
  font-size: 16px;
  font-weight: 600;
  color: #333;
}

.seal-start-btn {
  width: 90px;
  font-size: 16px;
  font-weight: 600;
}

.seal-rate {
  font-size: 16px;
  color: #333;
}

.seal-inspector {
  margin-left: auto;
  display: flex;
  align-items: center;
  border: 1px solid #c3cede;
  border-radius: 4px;
  overflow: hidden;
  font-size: 14px;

  .inspector-label {
    background: #eef1f6;
    color: #666;
    padding: 5px 12px;
  }
  .inspector-name {
    background: #4a5e76;
    color: #fff;
    padding: 5px 16px;
    min-width: 60px;
    text-align: center;
  }
}

/* 底部统计条 */
.seal-bottom {
  flex-shrink: 0;
  display: flex;
  align-items: stretch;
  justify-content: space-around;
  padding: 4px 20px 2px;
  background: #fff;
  border-radius: 8px;
  margin-top: 6px;
}

.sb-item {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.sb-label {
  font-size: 18px;
  font-weight: 600;
  color: #2b5aa5;
  text-align: center;
  line-height: 1.1;

  .sb-unit { display: block; font-size: 12px; font-weight: 400; }
}

.sb-drop { color: #e0399b; }

.sb-val {
  font-size: 26px;
  font-weight: 700;
  color: #1a3a6b;
  min-width: 70px;
}

/* 曲线记录抓取进度提示 */
.curve-progress {
  color: #2b5aa5;
  font-size: 14px;
  font-weight: 600;
  margin-left: 16px;
}

/* 升压速率（整定压力模式）：紧随曲线记录进度显示 */
.rise-rate {
  color: #d46b08;
  font-size: 14px;
  font-weight: 600;
  margin-left: 16px;
}

/* 图表行：图表占满剩余宽度，右侧信息面板固定宽度 */
.chart-row {
  flex: 1;
  min-height: 200px;
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.chart-box {
  flex: 1;
  min-height: 200px;
  min-width: 0;
  background: #fff;
  border-radius: 8px;
  box-sizing: border-box;
}

/* 右侧安全阀信息面板 */
.info-panel {
  flex-shrink: 0;
  width: 250px;
  align-self: stretch;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #4a5e76;
  border-radius: 8px;
  box-sizing: border-box;
  padding: 10px;
  font-size: 13px;
  color: #333;
}

.panel-title {
  background: #4a5e76;
  color: #fff;
  text-align: center;
  font-weight: 600;
  padding: 6px 0;
  border-radius: 4px;
  margin-bottom: 10px;
}

.info-rows,
.gauge-rows {
  margin-bottom: 10px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 5px 6px;
  background: #f4f6fa;
  border-radius: 4px;
  margin-bottom: 4px;
  gap: 8px;

  .label { color: #666; flex-shrink: 0; }
  .value { color: #2b5aa5; font-weight: 600; text-align: right; word-break: break-all; }
}

.panel-section {
  background: #4a5e76;
  color: #fff;
  text-align: center;
  font-weight: 600;
  padding: 5px 0;
  border-radius: 4px;
  margin: 10px 0 8px;
}

.range-value {
  text-align: center;
  font-size: 18px;
  font-weight: 700;
  color: #2b5aa5;
  background: #f4f6fa;
  border-radius: 4px;
  padding: 8px 0;
}

.seat-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
  border: 1px solid #c3cede;
  border-radius: 4px;
  margin-bottom: 5px;
  background: #fff;

  .seat-name { color: #333; font-weight: 600; }

  &.active {
    background: #2b5aa5;
    border-color: #2b5aa5;
    .seat-name, .seat-force { color: #fff; }
  }
}

/* 报告底部样式 */
.report-footer { margin-top: 20px; padding: 20px; background: #fff; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
.qr-box { text-align: center; color: #666; font-size: 14px; }
.qr-img { width: 120px; height: 120px; display: block; margin-bottom: 8px; }
.footer-text { text-align: right; color: #666; font-size: 14px; line-height: 1.8; }

/* 报警时的卡片闪烁动画 */
@keyframes flash {
  from { background-color: #ff4d4f; }
  to { background-color: #ff7875; }
}

.address-switcher {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: 20px;
  color: #333;
  font-weight: bold;
}
.addr-btn {
  padding: 6px 16px;
  border: 1px solid #1890ff;
  background: #fff;
  color: #1890ff;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.3s;
}
.addr-btn:hover {
  background: #e6f7ff;
}
.addr-btn.active {
  background: #1890ff;
  color: #fff;
}
</style>