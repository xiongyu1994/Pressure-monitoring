<template>
  <n-modal 
    v-model:show="showModal" 
    preset="card" 
    title="校验记录预览" 
    style="width: 95vw; max-width: 1400px; height: calc(100vh - 40px);"
    :bordered="false"
    :closable="true"
    class="preview-modal"
  >
    <div class="preview-container">
      <!-- 1. 顶部查询条件 -->
      <div class="query-section">
        <div class="section-title">查询历史记录</div>
        <n-space align="center">
        <n-form inline label-placement="left" :show-feedback="false" class="query-form">
          <n-form-item label="校验编码：">
            <n-input
              v-model:value="queryCode"
              placeholder="请输入校验编码"
              style="width: 200px;"
              clearable
              @keyup.enter="doQuery"
            />
          </n-form-item>
          <n-form-item label="校验日期：" style="margin-left: 40px;">
            <n-date-picker
              v-model:value="dateRange"
              type="daterange"
              placeholder="开始日期 → 结束日期"
              clearable
              style="width: 320px;"
            />
          </n-form-item>
          <n-form-item style="margin-left: 16px;">
            <n-button type="primary" size="small" :loading="loading" @click="doQuery">查询</n-button>
          </n-form-item>
        </n-form>

        <!-- 查询结果：选中哪条，下方设备信息与定压记录就显示哪条 -->
        <div class="record-row">
          <span class="record-label">历史记录：</span>
          <n-select
            v-model:value="selectedId"
            class="record-select"
            :options="recordOptions"
            :placeholder="loading ? '查询中…' : '输入校验编号 / 单位名称搜索，或滚动加载更多'"
            :disabled="loading && !recordOptions.length"
            filterable
            clearable
            remote
            :loading="loading"
            :clear-filter-after-select="true"
            @search="onRecordSearch"
            @scroll="onRecordScroll"
          >
            <template #empty>
              <div class="sel-empty">{{ loading ? '查询中…' : '无匹配的校验记录' }}</div>
            </template>
          </n-select>
          <span class="record-tip">{{ recordTip }}</span>
        </div>
        </n-space>
      </div>

      <n-divider style="margin: 10px 0;" />

      <!-- 2. 基础信息区 (使用 Naive UI 的 Descriptions) -->
      <div class="info-section">
        <div class="section-title">设备信息</div>
        <div class="info-wrapper">
          <n-descriptions 
            label-placement="left" 
            bordered 
            :column="4" 
            size="small"
            class="custom-descriptions"
          >
            <n-descriptions-item label="使用单位">{{ fmtV(info.custName) }}</n-descriptions-item>
            <n-descriptions-item label="制造单位">{{ fmtV(info.manufacturer) }}</n-descriptions-item>
            <n-descriptions-item label="校验日期">{{ info.dateText }}</n-descriptions-item>

            <n-descriptions-item label="设备类型">{{ fmtV(info.equipType) }}</n-descriptions-item>
            <n-descriptions-item label="安全阀型号">{{ fmtV(info.vavleModel) }}</n-descriptions-item>
            <n-descriptions-item label="校验编号">{{ fmtV(info.orderCode) }}</n-descriptions-item>

            <n-descriptions-item label="安全阀类型">{{ fmtV(info.vavleType) }}</n-descriptions-item>
            <n-descriptions-item label="工作介质">{{ fmtV(info.workingMedia) }}</n-descriptions-item>
            <n-descriptions-item label="执行标准">{{ standardText }}</n-descriptions-item>

            <n-descriptions-item label="工作压力">{{ fmtV(info.workingPress) }}</n-descriptions-item>
            <n-descriptions-item label="压力级别范围">{{ pressClassRange }}</n-descriptions-item>
            <n-descriptions-item label="校验介质">{{ fmtV(info.testMedia) }}</n-descriptions-item>

            <n-descriptions-item label="要求整定压力">{{ fmtV(info.setPress) }}</n-descriptions-item>
          </n-descriptions>
        </div>
      </div>

      <n-divider style="margin: 10px 0;" />

      <!-- 3. 压力曲线图区：所选记录抓取的 3 段定压记录曲线 -->
      <div class="chart-section">
        <div class="section-title">定压记录</div>
        <div v-if="displayCurves.length" class="charts-grid">
          <div v-for="(c, i) in displayCurves" :key="i" class="chart-card">
            <div class="chart-header">
              <div class="ch-line">
                <span class="ch-no">{{ REC_LABELS[i] }}</span>
                <span class="ch-sub">实测开启压力</span>
              </div>
              <span class="chart-val">{{ fmtPeak(c.peak) }} <small>MPa</small></span>
            </div>
            <div :ref="(el) => setChartRef(el, i)" class="chart-box"></div>
          </div>
        </div>
        <div v-else class="charts-empty">
          {{ loading ? '正在加载校验记录…' : '暂无定压记录曲线，请先在整定压力模式下抓取曲线记录' }}
        </div>

        <!-- 曲线下方信息：密封试验压力 / 校验结论 / 维护检修说明（与校验台「记录浏览」一致） -->
        <div v-if="displayCurves.length" class="curves-rows">
          <div class="cr-row">
            <span class="cr-label">密封试验压力</span>
            <span v-for="(c, i) in displayCurves" :key="'p' + i" class="cr-cell">
              {{ fmtPeak(info.tightnessPress) }} <small>MPa</small>
            </span>
          </div>
          <div class="cr-row">
            <span class="cr-label">校验结论</span>
            <span
              class="cr-cell cr-conclusion"
              :class="overallConclusion === TEST_STATUS.FAIL ? 'cr-fail' : (overallConclusion === TEST_STATUS.PASS ? 'cr-pass' : '')"
            >{{ overallConclusion }}</span>
          </div>
          <div class="cr-row cr-maintain">
            <span class="cr-label">维护检修说明</span>
            <n-checkbox-group :value="maintainPicked" class="cr-boxes" disabled>
              <n-checkbox v-for="o in MAINTAIN_OPTIONS.slice(0, 3)" :key="o" :value="o" :label="o" />
              <n-checkbox value="其他" :label="maintainOtherLabel" />
            </n-checkbox-group>
          </div>
        </div>
      </div>

      <!-- 4. 底部操作条：连续导出 / 导出为txt / 一键打标 / 记录翻页 -->
      <div class="action-bar">
        <n-space align="center" justify="center">
            <n-checkbox v-model:checked="continuousExport" class="ab-continuous">连续导出</n-checkbox>
            <n-button size="small" @click="exportMarkTxt">导出为txt</n-button>
            <n-button size="small" type="primary" @click="oneKeyMark">一键打标</n-button>
            <n-space align="center">
                <n-button size="small" :disabled="!canPrev" @click="gotoRecord(0)">第一条</n-button>
                <n-button size="small" :disabled="!canPrev" @click="gotoRecord(navIndex - 1)">上一条</n-button>
                <span class="ab-pos">{{ navOptions.length ? `${navPos}/${navOptions.length}` : '--' }}</span>
                <n-button size="small" :disabled="!canNext" @click="gotoRecord(navIndex + 1)">下一条</n-button>
                <n-button size="small" :disabled="!canNext" @click="gotoRecord(navOptions.length - 1)">最后一条</n-button>
            </n-space>
        </n-space>
      
      </div>
    </div>
  </n-modal>
</template>

<script setup>
import { ref, computed, nextTick, watch, onUnmounted } from 'vue'
import {
  NModal, NForm, NFormItem, NInput, NDatePicker, NDivider, NDescriptions, NDescriptionsItem,
  NSelect, NButton, NCheckbox, NCheckboxGroup, useMessage
} from 'naive-ui'
import * as echarts from 'echarts'
import { fetchHistoryList } from '../api/task'
import { stageMarkText, markTcpAvailable, markTcpConfigPort } from '../utils/markTcp'
import { TEST_STATUS, MAINTAIN_ITEM, MAINTAIN_OTHER_EMPTY, VERDICT_PENDING } from '../constants/business'

// ================= 外部数据 =================
// task：当前校验编号的任务行（Home 传入，/c/task/list 数据）；存盘后为 null
// curves：该单号抓取的定压记录曲线（PressureMonitorNew 曲线抓取产出，1~3 条）
const props = defineProps({
  task: { type: Object, default: null },
  curves: { type: Array, default: () => [] }
})

const message = useMessage()
const showModal = ref(false)

// 历史记录（后端 /c/history/list：已出结果工单，按校验时间倒序，第一条即最近一次）
const CURRENT_KEY = '__current__'
const loading = ref(false)
const queryCode = ref('')
const dateRange = ref(null)
const historyList = ref([])
const selectedId = ref(null)
// 当天/条件查不到记录、兜底展示最近一次时的说明（正常查询为空）
const fallbackNote = ref('')

// 下拉分页/远程搜索状态
const HIST_PAGE_SIZE = 20
const histPage = ref(1)
const histTotal = ref(0)
const hasMore = computed(() => historyList.value.length < histTotal.value)
const histKeyword = ref('')          // 下拉远程搜索关键字（校验编号 / 单位名称）
let searchTimer = null

// 选中的历史记录：选中「当前校验（未存盘）」时为 null，走本地 props 数据
const record = computed(() => {
  if (selectedId.value === CURRENT_KEY) return null
  return historyList.value.find((r) => r.id === selectedId.value) || null
})

// 空值显示 --
const fmtV = (val) => (val === null || val === undefined || val === '' ? '--' : val)
const fmtPeak = (p) => (p === null || p === undefined || !Number.isFinite(Number(p)) ? '--' : Number(p).toFixed(2))

// 后端时间（2026-11-23 17:09:39）→ 2026年11月23日
const fmtDate = (s) => {
  if (!s) return '--'
  const d = new Date(String(s).replace(/-/g, '/'))
  if (Number.isNaN(d.getTime())) return String(s).slice(0, 10) || '--'
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

// 下拉选项：当前校验（未存盘，有任务时才出现） + 查到的历史记录 + 加载更多提示
// 搜索关键字非空时不显示「当前校验」，只列匹配的远程结果
const recordOptions = computed(() => {
  const opts = []
  if (props.task && !histKeyword.value) {
    opts.push({ label: `当前校验（未存盘）｜${props.task.orderCode || '--'}`, value: CURRENT_KEY })
  }
  historyList.value.forEach((r) => {
    const verdict = r.testStatus ? `｜${r.testStatus}` : ''
    opts.push({
      label: `${r.orderCode || '--'}｜${fmtDate(r.inspectorTime)}｜${r.custName || '--'}${verdict}`,
      value: r.id
    })
  })
  if (hasMore.value) {
    opts.push({ label: `—— 已加载 ${historyList.value.length}/${histTotal.value} 条，滚动加载更多 ——`, value: '__more__', disabled: true })
  } else if (historyList.value.length && !histKeyword.value) {
    opts.push({ label: `—— 共 ${historyList.value.length} 条，已全部加载 ——`, value: '__end__', disabled: true })
  }
  return opts
})

// 当天 0 点时间戳（日期选择器默认值、查询参数都按当天算）
const todayStart = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

const recordTip = computed(() => {
  if (loading.value && !historyList.value.length) return '正在查询…'
  if (fallbackNote.value) return fallbackNote.value
  if (!historyList.value.length) return '未查询到校验记录'
  const total = histTotal.value || historyList.value.length
  const loaded = hasMore.value ? `（已加载 ${historyList.value.length}）` : ''
  // 「当前校验（未存盘）」不属于历史记录，只报总数；选中的历史项按其在 historyList 中的位置计数
  if (selectedId.value === CURRENT_KEY) return `共 ${total} 条历史记录${loaded}`
  const idx = historyList.value.findIndex((r) => r.id === selectedId.value)
  return `共 ${total} 条历史记录${loaded}${idx >= 0 ? `，当前第 ${idx + 1} 条` : ''}`
})

// 校验日期：当天（当前任务未存盘时展示）
const todayText = computed(() => {
  const n = new Date()
  return `${n.getFullYear()}年${n.getMonth() + 1}月${n.getDate()}日`
})

// 设备信息：优先所选历史记录，其次当前任务
const info = computed(() => {
  const r = record.value
  if (r) {
    return {
      custName: r.custName,
      equipType: r.equipType,
      vavleType: r.vavleType,
      workingPress: r.workingPress,
      setPress: r.setPress,
      manufacturer: r.manufacturer,
      vavleModel: r.vavleModel,
      workingMedia: r.workingMedia,
      pressClassRangeMin: r.pressClassRangeMin,
      pressClassRangeMax: r.pressClassRangeMax,
      orderCode: r.orderCode,
      tightnessPress: r.tightnessPress,
      testMedia: r.testMedia,
      dateText: fmtDate(r.inspectorTime)
    }
  }
  const t = props.task || {}
  return {
    custName: t.custName,
    equipType: t.equipType,
    vavleType: t.vavleType,
    workingPress: t.workingPress,
    setPress: t.setPress,
    manufacturer: t.manufacturer,
    vavleModel: t.vavleModel,
    workingMedia: t.workingMedia,
    pressClassRangeMin: t.pressClassRangeMin,
    pressClassRangeMax: t.pressClassRangeMax,
    orderCode: t.orderCode,
    tightnessPress: t.tightnessPress,
    testMedia: t.testMedia,
    // 当前任务未存盘：校验日期按当天显示；什么都没有时留空
    dateText: t.orderCode ? todayText.value : '--'
  }
})

// 维护检修说明：B 端提交结果时多选（解体、清洗、除锈 / 先脱脂 / 经解体检查合格 / 其他），
// 存 workorder_result.maintenance_info（多项用「；」拼接），这里还原成复选框勾选状态（只读展示）
const MAINTAIN_OPTIONS = Object.values(MAINTAIN_ITEM)
const maintainPicked = computed(() => {
  const raw = String(record.value?.maintenanceInfo || '').trim()
  if (!raw) return []
  const picked = raw.split(/[；;]/).map((s) => s.trim()).filter(Boolean)
  return MAINTAIN_OPTIONS.filter((o) => picked.some((p) => p === o || p.includes(o)))
})
const maintainOtherLabel = computed(() => {
  const raw = String(record.value?.maintenanceInfo || '').trim()
  return raw ? MAINTAIN_ITEM.OTHER : MAINTAIN_OTHER_EMPTY
})

// 整体校验结论：整行只显示一个结论。优先取存盘时的结论（与报告一致）；
// 未存盘的当前任务按 ±3% 逐条判定后汇总（全部合格才显示合格）
const overallConclusion = computed(() => {
  const st = String(record.value?.testStatus || '').trim()
  if (st) return st
  const verdicts = displayCurves.value.map(verdictOf)
  if (!verdicts.length) return VERDICT_PENDING
  return verdicts.every((v) => v === TEST_STATUS.PASS) ? TEST_STATUS.PASS : TEST_STATUS.FAIL
})

// 单条记录的单次校验结论：峰值落在要求整定压力 ±3% 内 → 合格，否则不合格（与整定压力判定同一规则）
const verdictOf = (curve) => {
  const setP = Number(info.value.setPress)
  const peak = Number(curve?.peak)
  if (!Number.isFinite(setP) || setP <= 0 || !Number.isFinite(peak)) return VERDICT_PENDING
  if (peak > setP * 1.03) return TEST_STATUS.FAIL
  if (peak >= setP * 0.97) return TEST_STATUS.PASS
  return TEST_STATUS.FAIL
}

// 压力级别范围：压力级别下限 ~ 上限
const pressClassRange = computed(() => {
  const lo = info.value.pressClassRangeMin
  const hi = info.value.pressClassRangeMax
  if (lo === null && hi === null) return '--'
  if (lo === undefined && hi === undefined) return '--'
  return `${fmtV(lo)} - ${fmtV(hi)}`
})

// 执行标准：优先用所选历史记录落库的 execStandard（存盘时随评论表单写入），
// 没有再回退 localStorage（当前任务填写的评论，CommentFormModal 持久化）；
// 都没有（存量旧记录 + 本机没保存过勾选）时按默认三项展示（与存盘默认/记录报告兜底一致）
const DEFAULT_STD_TEXT = 'TSG 92-2026；GB/T12241-2021；GB/T12243-2021'
const standardText = computed(() => {
  const saved = String(record.value?.execStandard || '').trim()
  if (saved) return saved
  try {
    const arr = JSON.parse(window.localStorage.getItem('pm-standard-selected') || 'null')
    if (Array.isArray(arr) && arr.length) return arr.join('；')
  } catch (e) { /* 存储异常时显示默认 */ }
  return DEFAULT_STD_TEXT
})

// ================= 定压记录曲线 =================
const REC_LABELS = ['第一次', '第二次', '第三次']
// 历史记录取后端存的 3 段曲线；当前任务取内存里已抓取的（最多 3 段）
const displayCurves = computed(() =>
  record.value ? (record.value.curves || []).slice(0, 3) : (props.curves || []).slice(0, 3)
)

// 动态收集图表容器 DOM
const chartEls = []
const setChartRef = (el, i) => { chartEls[i] = el }
let chartInstances = []

// 曲线图表配置：校验台风格，与首页实时曲线一致（黑底、绿色轴线网格、红色曲线、十字指针）
// X 轴 = 时间(s)：101 个采样点均分曲线记录时长（存盘时记录，旧数据无时长按 10s 兜底）
const getChartOption = (curve) => {
  const peak = Number(curve?.peak)
  const yMax = Number.isFinite(peak) && peak > 0
    ? Math.max(Math.ceil(peak * 1.3 * 10) / 10, 0.2)
    : 1.0
  // 曲线记录时长（秒）：优先取存盘/内存里的 dur，缺失时从 startTime/endTime 现算，旧数据无时长按 10s 兜底
  const dur = Number(curve?.dur) || (curve?.startTime && curve?.endTime
    ? (Number(curve.endTime) - Number(curve.startTime)) / 1000
    : NaN)
  const xMax = Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : 10
  return {
    backgroundColor: '#000000',
    grid: { top: 12, right: 14, bottom: 40, left: 56 },
    // 不展示鼠标悬停提示（含十字指针），曲线为静态展示
    tooltip: { show: false },
    xAxis: {
      type: 'value',
      min: 0,
      max: xMax,
      name: '时间(s)',
      nameLocation: 'middle',
      nameGap: 20,
      nameTextStyle: { color: '#00FF00', fontSize: 11 },
      axisLine: { show: true, lineStyle: { color: '#00FF00', width: 1 } },
      axisTick: { show: true, inside: true, lineStyle: { color: '#00FF00' } },
      axisLabel: {
        color: '#00FF00', fontSize: 10,
        // 整秒显示整数；短曲线自适应刻度（0.2/0.4…）保留 1 位小数，避免取整后相邻刻度重复
        formatter: (v) => { const n = Number(v); return Number.isInteger(n) ? `${n}` : n.toFixed(1) }
      },
      splitLine: { show: true, lineStyle: { color: '#00FF00', opacity: 0.3 } }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: yMax,
      name: '压力(MPa)',
      nameLocation: 'middle',
      nameRotate: 90,
      nameGap: 38,
      nameTextStyle: { color: '#00FF00', fontSize: 11 },
      axisLine: { show: true, lineStyle: { color: '#00FF00', width: 1 } },
      axisTick: { show: true, inside: true, lineStyle: { color: '#00FF00' } },
      axisLabel: { color: '#00FF00', fontSize: 10, formatter: (v) => v.toFixed(2) },
      splitLine: { show: true, lineStyle: { color: '#00FF00', opacity: 0.3 } }
    },
    series: [
      {
        data: (curve?.points || []).map((p, i) => [(i / 100) * xMax, p]),
        type: 'line',
        smooth: 0.5,
        symbol: 'none',
        connectNulls: false,
        lineStyle: { color: '#FF0000', width: 2 }
      }
    ]
  }
}

const initCharts = () => {
  // 释放旧实例，按当前曲线数量重建
  chartInstances.forEach((c) => c && c.dispose())
  chartInstances = []
  displayCurves.value.forEach((curve, i) => {
    const el = chartEls[i]
    if (el) {
      const inst = echarts.init(el)
      inst.setOption(getChartOption(curve))
      chartInstances.push(inst)
    }
  })
  // 弹窗打开有过渡动画，动画结束后再校正一次图表尺寸
  setTimeout(() => chartInstances.forEach((c) => c && c.resize()), 300)
}

// 切换记录 / 查询结果变化后重绘曲线（v-if 重建 DOM，需等下一帧）
watch(displayCurves, () => {
  if (!showModal.value) return
  nextTick(() => initCharts())
})

// 弹窗改为弹性布局后图表高度随窗口伸缩，窗口尺寸变化时同步重算
const onWinResize = () => {
  chartInstances.forEach((c) => c && c.resize())
}
window.addEventListener('resize', onWinResize)
onUnmounted(() => window.removeEventListener('resize', onWinResize))

// 按当前条件拉一次（带分页 / 下拉搜索关键字）
// 注意：历史记录下拉暂时不受顶部「校验日期」过滤，始终展示全部历史；
//       校验编码（orderCode）过滤保留，下拉搜索关键字（keyword）用于编号/单位名过滤。
const queryOnce = (page = 1, keyword = '') => {
  return fetchHistoryList({
    orderCode: (queryCode.value || '').trim(),
    keyword,
    page,
    limit: HIST_PAGE_SIZE
  })
}

// 查询历史记录。
//  append=false：重新查询（重置到第 1 页、清空已有列表）；append=true：加载下一页并追加。
//  下拉数据不受顶部日期过滤；选中策略：有历史记录优先展示最新一条，无历史才回退「当前校验（未存盘）」。
const loadHistory = async ({ append = false } = {}) => {
  if (loading.value) return
  loading.value = true
  if (!append) fallbackNote.value = ''
  try {
    const page = append ? histPage.value + 1 : 1
    const kw = histKeyword.value || ''
    const res = await queryOnce(page, kw)
    const list = res?.list || []
    if (append) {
      // 去重追加（按 id）
      const ids = new Set(historyList.value.map((r) => r.id))
      historyList.value = historyList.value.concat(list.filter((r) => !ids.has(r.id)))
    } else {
      historyList.value = list
    }
    histPage.value = page
    if (res?.total != null) histTotal.value = res.total
    else if (!append) histTotal.value = list.length
    // 非追加时默认选中最新一条；追加加载不改变当前选中
    if (!append) {
      selectedId.value = historyList.value.length ? historyList.value[0].id : (props.task && !kw ? CURRENT_KEY : null)
    }
  } catch (e) {
    if (!append) {
      historyList.value = []
      histTotal.value = 0
      selectedId.value = props.task && !histKeyword.value ? CURRENT_KEY : null
    }
    message.error(e.message || '查询校验记录失败')
  } finally {
    loading.value = false
    nextTick(() => initCharts())
  }
}

// 加载下一页（hasMore 由 list.length < total 推导；滚动触底时调用）
const loadMore = () => {
  if (hasMore.value && !loading.value) loadHistory({ append: true })
}

// 下拉远程搜索（防抖）；关键字变化后重置到第 1 页重新查询
const onRecordSearch = (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const kw = String(val || '').trim()
    if (kw === histKeyword.value) return
    histKeyword.value = kw
    histTotal.value = 0
    loadHistory({ append: false })
  }, 250)
}

// 下拉滚动触底加载更多：Naive UI on-scroll 回调参数是 { scrollTop, scrollHeight, clientHeight } 的比例或像素
const onRecordScroll = (e) => {
  if (!hasMore.value || loading.value) return
  const el = e?.target
  if (!el) return
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30
  if (nearBottom) loadMore()
}

// 点「查询」：按顶部条件重新查，结果默认选最新一条。
// 只按日期筛选时若查不到，兜底展示最近一次；指定了校验编码则如实显示查不到
const doQuery = () => {
  histKeyword.value = ''
  loadHistory()
}

// ================= 记录翻页（第一条 / 上一条 / 下一条 / 最后一条） =================
// 只统计真实可选记录：排除末尾「加载更多 / 已全部加载」等 disabled 提示项，
// 避免总数多算 1、且「最后一条」误跳到提示项导致数据空白。
const navOptions = computed(() => recordOptions.value.filter((o) => !o.disabled))
const navIndex = computed(() => navOptions.value.findIndex((o) => o.value === selectedId.value))
const navPos = computed(() => Math.max(navIndex.value, 0) + 1)
const canPrev = computed(() => navIndex.value > 0)
const canNext = computed(() => navIndex.value >= 0 && navIndex.value < navOptions.value.length - 1)
const gotoRecord = (idx) => {
  const opts = navOptions.value
  if (!opts.length || idx < 0 || idx >= opts.length) return
  selectedId.value = opts[idx].value
}


// ================= 打标数据导出（连续导出 / 导出为txt / 一键打标） =================
const continuousExport = ref(false)

// 日期 → [年个位, 年两位, 年四位, 月, 日]（对齐打标样例的日期拆位：6,26,2026,04,21）
const pad2n = (n) => String(n).padStart(2, '0')
const dateParts = (d) => [
  String(d.getFullYear() % 10),
  String(d.getFullYear() % 100),
  String(d.getFullYear()),
  pad2n(d.getMonth() + 1),
  pad2n(d.getDate())
]

// 下次校验日期 = 校验日期 + 周期年 − 1 天（与报告/铭牌口径一致）
const nextCheckDate = (rec) => {
  const base = rec?.inspectorTime ? new Date(String(rec.inspectorTime).replace(/-/g, '/')) : null
  if (!base || Number.isNaN(base.getTime())) return null
  const period = Math.max(1, Number(rec.periodYears) || 1)
  const d = new Date(base)
  d.setFullYear(d.getFullYear() + period)
  d.setDate(d.getDate() - 1)
  return d
}

// 一条打标数据 = 20 列逗号分隔（列位对齐科峰打标机样例行：
// 06,0.00,0,00,6,26,2026,04,21,7,27,2027,04,20,/,编号,二维码URL,产品编号,,25）
const buildMarkRow = (rec) => {
  const chk = rec?.inspectorTime ? new Date(String(rec.inspectorTime).replace(/-/g, '/')) : null
  const nxt = nextCheckDate(rec)
  const dParts = chk && !Number.isNaN(chk.getTime()) ? dateParts(chk) : ['', '', '', '', '']
  const nParts = nxt ? dateParts(nxt) : ['', '', '', '', '']
  const sp = Number(rec?.setPress) || 0
  return [
    pad2n(chk ? chk.getFullYear() % 10 : 0),        // 1 校验年个位两位补零（样例 06，口径待打标端确认）
    sp.toFixed(2),                                  // 2 要求整定压力
    String(Math.floor(sp)),                         // 3 整定压力整数位
    sp.toFixed(2).split('.')[1] || '00',            // 4 整定压力小数两位
    dParts[0], dParts[1], dParts[2], dParts[3], dParts[4],   // 5-9 校验日期拆位
    nParts[0], nParts[1], nParts[2], nParts[3], nParts[4],   // 10-14 下次校验日期拆位
    '/',                                            // 15 分隔符（样例固定）
    rec?.orderCode || '',                           // 16 校验编号
    rec?.reportUrl || '',                           // 17 报告二维码地址
    rec?.manuNo || '',                              // 18 产品编号
    '',                                             // 19 空列（样例为空）
    rec?.diameterNominal ?? ''                      // 20 公称通径（样例 25，口径待打标端确认）
  ].join(',')
}

// ================= 一键打标（金特镭 SeaCAD 模板对接） =================
// 两种对接模式（参考打标机实拍：模板「一键打标202607.otrx」按 9 段字段布局）：
// ① 文件（TXT）元素：说明书 4.8.4.7，每个框位按【行号】关联 txt 文件，
//    输出 9 行（纯 ASCII）：1校验编号 2整定压力 3-5校验日期年/月/日(年2位)
//    6-8下次校验年/月/日(年2位) 9二维码内容
// ② 网络通讯元素：说明书 4.8.4.5，打标软件标刻时作为 TCP 客户端向 C 端发送命令，
//    C 端回一 行逗号分隔文本（同样 9 段）：编号,压力,年,月,日,年,月,日,二维码
//    （实拍样例：36006,0.30,26,11,24,27,11,23,<二维码URL>）
const buildMarkLines = (rec) => {
  const chk = rec?.inspectorTime ? new Date(String(rec.inspectorTime).replace(/-/g, '/')) : null
  const nxt = nextCheckDate(rec)
  const ok = (d) => d && !Number.isNaN(d.getTime())
  return [
    rec?.orderCode || '',                                            // 1 校验编号
    (Number(rec?.setPress) || 0).toFixed(2),                         // 2 整定压力
    ok(chk) ? pad2n(chk.getFullYear() % 100) : '',                   // 3 校验年(2位)
    ok(chk) ? pad2n(chk.getMonth() + 1) : '',                        // 4 校验月
    ok(chk) ? pad2n(chk.getDate()) : '',                             // 5 校验日
    ok(nxt) ? pad2n(nxt.getFullYear() % 100) : '',                   // 6 下次年(2位)
    ok(nxt) ? pad2n(nxt.getMonth() + 1) : '',                        // 7 下次月
    ok(nxt) ? pad2n(nxt.getDate()) : '',                             // 8 下次日
    rec?.reportUrl || ''                                             // 9 二维码内容
  ]
}

// 网络通讯应答行：按打标模板「一键打标.orzx」内嵌的原始样例格式（26 段逗号分隔）生成。
// 模板按逗号分割后取段分发（POS=段号 → NAME=对象）：
//   seg2→整定压力框  seg12/14/15→校验年/月/日  seg17/19/20→下次校验年/月/日
//   seg23→二维码     seg24→校验编号框（段5~10未被引用，按样例补零）
// 样例：ZL2606014,0.84,0,84,0.84,0,-16,0.76,0,-24,6,26,2026,06,10,7,27,2027,06,09,/,ZL2606014,http://...,783472,,15
const buildMarkCsvLine = (rec) => {
  const chk = rec?.inspectorTime ? new Date(String(rec.inspectorTime).replace(/-/g, '/')) : null
  const nxt = nextCheckDate(rec)
  const ok = (d) => d && !Number.isNaN(d.getTime())
  const dP = ok(chk) ? dateParts(chk) : ['', '', '', '', '']
  const nP = ok(nxt) ? dateParts(nxt) : ['', '', '', '', '']
  const sp = Number(rec?.setPress) || 0
  const manuNo = rec?.manuNo || ''
  return [
    manuNo,                                          // 1 产品编号
    sp.toFixed(2),                                   // 2 整定压力
    String(Math.floor(sp)),                          // 3 压力整数位
    sp.toFixed(2).split('.')[1] || '00',             // 4 压力小数两位
    sp.toFixed(2),                                   // 5 辅助字段（样例同压力）
    '0',                                             // 6 辅助字段（未被引用）
    '0',                                             // 7 辅助字段（样例 -16）
    '0',                                             // 8 辅助字段（样例 0.76）
    '0',                                             // 9 辅助字段（未被引用）
    '0',                                             // 10 辅助字段（样例 -24）
    dP[0], dP[1], dP[2], dP[3], dP[4],               // 11-15 校验日期拆位
    nP[0], nP[1], nP[2], nP[3], nP[4],               // 16-20 下次校验日期拆位
    '/',                                             // 21 分隔符（样例固定）
    manuNo,                                          // 22 产品编号（样例与段1相同）
    rec?.reportUrl || '',                            // 23 二维码地址
    rec?.orderCode || '',                            // 24 校验编号
    '',                                              // 25 空（样例为空）
    rec?.diameterNominal ?? ''                       // 26 公称通径（样例 15）
  ].join(',')
}

// 打标 txt 落盘路径（打标软件模板里按此路径关联文件）；可在控制台改 localStorage['markFilePath']
const MARK_FILE_DEFAULT = 'D:\\打标数据\\mark_data.txt'
const markFilePath = () => localStorage.getItem('markFilePath') || MARK_FILE_DEFAULT

// Electron 渲染进程（nodeIntegration）可直写本地文件；浏览器调试降级为下载
const nodeFs = () => {
  try {
    return typeof window.require === 'function' ? window.require('fs') : null
  } catch (e) {
    return null
  }
}

const downloadTextFile = (content, filename) => {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const downloadMarkTxt = (records, filename) => {
  const content = records.map(buildMarkRow).join('\r\n') + '\r\n'
  downloadTextFile(content, filename)
}

const MARK_TIP = '字段顺序：1校验编号 2整定压力 3~5校验日期(年月日) 6~8下次校验(年月日) 9二维码内容；推荐每个框位绑一个「网络通讯」元素、命令填 GET1~GET9 取对应字段'

// 导出为txt：勾选「连续导出」时导出当前查询的全部记录，否则只导当前选中记录
const exportMarkTxt = () => {
  let targets = []
  if (continuousExport.value) {
    targets = historyList.value
  } else if (record.value) {
    targets = [record.value]
  }
  if (!targets.length) {
    message.warning(continuousExport.value ? '当前查询没有可导出的记录' : '请先选中一条已存盘的校验记录')
    return
  }
  const name = continuousExport.value
    ? `打标数据_${targets.length}条_${new Date().toISOString().slice(0, 10)}.txt`
    : `打标数据_${targets[0].orderCode || '未编号'}.txt`
  downloadMarkTxt(targets, name)
  message.success(`已导出 ${targets.length} 条打标数据：${name}`)
}

// 一键打标：双模式同时生效——
// ① 网络通讯模式：把当前记录的 9 段逗号文本暂存到 C 端 TCP 应答服务（markTcp.js），
//    打标软件标刻时向该端口发请求即取走该文本（Electron 环境）；
// ② 文件模式：把 9 行文本写入打标软件关联的 txt 文件（Electron 环境）；
// 浏览器环境无 node 能力，两者均降级为下载文件手动处理
const oneKeyMark = async () => {
  const rec = record.value
  if (!rec?.orderCode) {
    message.warning(props.task ? '当前校验尚未存盘，请先存盘后再打标' : '请先选中一条已存盘的校验记录')
    return
  }
  if (!rec.reportUrl) {
    message.warning('该记录还没有报告链接，请等报告生成后（存盘成功）再打标')
    return
  }
  // ① 网络通讯模式：暂存应答文本并确保 TCP 服务监听
  if (markTcpAvailable()) {
    const r = await stageMarkText(buildMarkCsvLine(rec), rec.orderCode)
    if (r.ok) {
      message.success(`打标数据已就绪（${rec.orderCode}），TCP 应答服务监听端口 ${r.port}。请在打标软件「网络通讯」元素中把 IP 指向本机、端口填 ${r.port}，点击标刻即可取数`)
    } else {
      message.warning(`TCP 应答服务启动失败：${r.error}。仍可用文件模式打标`)
    }
  }
  // ② 文件模式：写 txt
  const content = buildMarkLines(rec).join('\r\n') + '\r\n'
  const fs = nodeFs()
  if (fs) {
    try {
      const p = markFilePath()
      fs.mkdirSync(p.replace(/[\\/][^\\/]+$/, ''), { recursive: true })
      fs.writeFileSync(p, content, 'utf8')
      message.success(`打标数据已写入 ${p}（${rec.orderCode}）。文件模式请在软件「文件(TXT)」元素中按行号关联：${MARK_TIP}`)
    } catch (e) {
      message.error('写入打标文件失败：' + (e?.message || e) + '。可用浏览器导出 txt 手动拷贝到打标机')
    }
  } else {
    downloadTextFile(content, `打标数据_${rec.orderCode}.txt`)
    message.success(`已下载 ${rec.orderCode} 的打标数据。请放到打标机模板关联的 txt 文件位置。${MARK_TIP}`)
  }
}

const open = () => {
  showModal.value = true
  queryCode.value = ''
  // 校验日期默认填当天
  dateRange.value = [todayStart(), todayStart()]
  historyList.value = []
  histPage.value = 1
  histTotal.value = 0
  histKeyword.value = ''
  if (searchTimer) clearTimeout(searchTimer)
  fallbackNote.value = ''
  continuousExport.value = false
  selectedId.value = props.task ? CURRENT_KEY : null
  nextTick(() => initCharts())
  loadHistory()
}

defineExpose({ open })
</script>

<style scoped lang="scss">
// 1. 定义主题变量
$primary-color: #1890ff;
$text-main: #333333;
$text-label: #666666;
$bg-panel: #fafafa;
$border-color: #e8e8e8;

.preview-container {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden; // 一屏展示，不出现滚动条
  color: $text-main;
  font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Microsoft YaHei", sans-serif;

  // 统一标题样式
  .section-title {
    font-size: 15px;
    font-weight: bold;
    color: $primary-color;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    flex-shrink: 0;

    &::before {
      content: '';
      display: inline-block;
      width: 4px;
      height: 16px;
      background-color: $primary-color;
      margin-right: 8px;
      border-radius: 2px;
    }
  }

  // 查询表单微调
  .query-section {
    flex-shrink: 0;
  }

  .query-form {
    padding-left: 12px;
    :deep(.n-form-item-label) {
      color: $text-label;
      font-weight: normal;
    }
  }

  // 历史记录选择行：标签 + 下拉（自适应宽度，选项过长省略）+ 条数提示
  .record-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 12px;
    margin-top: 8px;

    .record-label {
      flex-shrink: 0;
      font-size: 14px;
      color: $text-label;
    }
    .record-select {
      flex: 1 1 auto;
      min-width: 0;
      max-width: 560px;
    }
    .record-tip {
      flex-shrink: 0;
      font-size: 12px;
      color: $text-label;
      white-space: nowrap;
    }
    .sel-empty {
      padding: 10px 0;
      text-align: center;
      font-size: 13px;
      color: $text-label;
    }
  }

  // 设备信息区
  .info-section {
    flex-shrink: 0;
  }

  .info-wrapper {
    padding-left: 12px;

    // 深度覆盖 Naive UI 表格的默认颜色，贴合工业风格
    :deep(.custom-descriptions) {
      .n-descriptions-table-border {
        border-color: $border-color;
      }
      .n-descriptions-table-header {
        background-color: $bg-panel;
        color: $text-label;
        font-weight: normal;
        width: 120px; // 固定标签宽度
        text-align: right;
      }
      .n-descriptions-table-content {
        color: $text-main;
        font-weight: 500;
      }
    }
  }

  // 图表展示区：占据剩余高度，曲线卡片与图表自适应伸缩
  .chart-section {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding-left: 12px;

    .charts-empty {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #999;
      font-size: 13px;
    }

    .charts-grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: minmax(0, 1fr);
      gap: 16px;

      .chart-card {
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: #ffffff;
        border: 1px solid $border-color;
        border-radius: 6px;
        padding: 8px 14px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
        transition: box-shadow 0.3s;

        &:hover {
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
        }

        .chart-header {
          flex-shrink: 0;
          margin-bottom: 6px;
          padding-bottom: 6px;
          border-bottom: 1px dashed $border-color;
          color: $text-main;

          /* 第一行：第几次 + 说明；第二行：实测值（卡片较窄时不会挤在一起） */
          .ch-line {
            display: flex;
            align-items: baseline;
            gap: 6px;
            font-size: 14px;
            font-weight: bold;

            .ch-no { flex-shrink: 0; }
            .ch-sub {
              min-width: 0;
              overflow: hidden;
              text-overflow: ellipsis;
              font-size: 12px;
              font-weight: normal;
              color: $text-label;
              white-space: nowrap;
            }
          }

          .chart-val {
            display: block;
            margin-top: 2px;
            color: $primary-color;
            font-size: 17px;
            font-weight: bold;
            font-family: Consolas, Monaco, monospace;
            small {
              font-size: 12px;
              color: $text-label;
              font-weight: normal;
            }
          }
        }

        // 图表容器：固定高度，保证 echarts 有确定尺寸可绘制
        .chart-box {
          width: 100%;
          height: 180px;
          flex-shrink: 0;
        }
      }
    }

    /* 曲线下方信息行：标签 + 三列（与三张曲线卡片对齐），结论跨列，维护检修说明通栏 */
    .curves-rows {
      flex-shrink: 0;
      margin-top: 10px;
      border: 1px solid $border-color;
      border-radius: 6px;
      overflow: hidden;

      .cr-row {
        display: grid;
        grid-template-columns: 130px repeat(3, minmax(0, 1fr));
        gap: 0 16px;
        padding: 6px 16px;
        font-size: 13px;
        color: $text-main;
        align-items: center;

        & + .cr-row {
          border-top: 1px solid $border-color;
        }

        .cr-label {
          color: $text-label;
        }

        .cr-cell {
          font-family: Consolas, Monaco, monospace;
          font-size: 15px;
          font-weight: 600;

          small {
            font-size: 12px;
            font-weight: normal;
            color: $text-label;
          }
        }

        /* 校验结论整行只显示一个，跨三列 */
        .cr-conclusion {
          grid-column: 2 / -1;
        }

        .cr-pass { color: #52c41a; }
        .cr-fail { color: #f5222d; }
      }

      /* 维护检修说明：通栏、浅底，复选框只读展示 */
      .cr-maintain {
        grid-template-columns: 130px 1fr;
        background: $bg-panel;
        padding-top: 8px;
        padding-bottom: 8px;

        .cr-boxes {
          display: flex;
          flex-wrap: wrap;
          gap: 6px 28px;

          :deep(.n-checkbox__label) {
            color: $text-main;
            font-size: 13px;
          }
        }
      }
    }
  }

  /* 底部操作条：连续导出 / 导出为txt / 一键打标 / 记录翻页（固定底部，不随内容滚动） */
  .action-bar {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid $border-color;
  }
}
</style>

<style lang="scss">
// n-modal 会把卡片传送到 body 下，scoped 样式匹配不到，弹窗骨架需用全局样式。
// 卡片纵向 flex：头部固定，内容区撑满剩余高度并禁止滚动，整体一屏展示。
.preview-modal {
  display: flex;
  flex-direction: column;

  .n-card-header {
    flex-shrink: 0;
  }

  .n-card__content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 8px 16px 10px;
  }
}
</style>
