<template>
  <div class="home-page">
    <div class="top-toolbar">
      <div class="toolbar-inner">
        <n-space size="large" align="center" class="tab-group">
          <div
              v-for="item in tabs"
              :key="item.name"
              class="tool-btn"
              :class="{ active: activeKey === item.name }"
              @click="handleOpenTaskModal(item)"
          >
              <n-icon size="20">
              <component :is="item.icon" />
              </n-icon>
              <span>{{ item.label }}</span>
          </div>
        </n-space>

        <div class="user-area">
          <span class="user-label">当前用户</span>
          <span class="user-name">{{ auth.displayName || auth.username }}</span>
          <span class="user-divider"></span>
          <button class="logout-btn" type="button" @click="handleLogout">退出登录</button>
        </div>
      </div>
    </div>

    <!-- 压力组件：占满工具栏以下的剩余高度，选中任务后右侧显示安全阀信息 -->
    <PressureMonitorNew
      ref="monitorRef"
      class="pressure-area"
      :task="currentTask"
      :mode="activeKey"
      @peak-change="handlePeakChange"
      @curves-change="handleCurvesChange"
      @seal-finished="sealDone = true"
    ></PressureMonitorNew>

    <!-- 任务组件 -->
    <TaskListModal ref="taskModalRef" @sendTask="getTask"/>
    <!-- 预览组件：展示当前校验编号的设备信息与抓取的定压记录曲线 -->
    <PreviewModal ref="previewModalRef" :task="currentTask" :curves="taskCurves" />
    <!-- 填写评论（确认后解锁「存盘」） -->
    <CommentFormModal ref="commentModalRef" :task="currentTask" @confirmed="commentDone = true" />
    <!-- 重新校验弹窗 -->
    <RestartModal ref="restartModalRef" @confirm="handleRestartConfirm" />
    <!-- 操作设置弹窗（内含压力表设定） -->
    <SettingsModal ref="settingsModalRef" :task="currentTask" />
    <!-- 存盘成功后的报告二维码弹窗（扫码查看 PDF 报告） -->
    <ReportQrModal ref="reportQrModalRef" />

    <!-- 底部按钮条：开始整定后显示；降压密封模式下由密封统计条替代 -->
    <div class="foot" v-if="currentTask && activeKey !== 'seal'">
      <n-space v-if="currentTask" :size="12" align="center" :wrap="false">
        <!-- 重新校验按钮 + 下方传感器编号/完成数量 -->
        <div class="reverify-col">
          <n-button type="primary" size="small" @click="reverify">重新校验</n-button>
          <div class="foot-meta">
            <span>传感器编号：{{ sensorNo }}</span>
            <span>完成数量：{{ doneCount }}</span>
          </div>
        </div>
        <p :class="verdictClass">整定压力：{{ peakText }}</p>
        <!-- 三次抓取记录的峰值：抓到第几次才出现对应字段（合格绿 / 不合格红） -->
        <p
          v-for="n in capturedCount"
          :key="n"
          :class="curveVerdictClass(n)"
        >第{{ CN_ORDER[n - 1] }}次:{{ curveValueText(n) }}</p>
      </n-space>
    </div>
  </div>
</template>

<script setup>
import PressureMonitorNew from '../components/PressureMonitorNew.vue'
import TaskListModal from '../components/TaskListModal.vue'
import PreviewModal from '../components/PreviewModal.vue'
import SettingsModal from '../components/SettingsModal.vue'
import ReportQrModal from '../components/ReportQrModal.vue'
import {
  ListOutline,
  TrendingDownOutline,
  LockClosedOutline,
  CreateOutline, // 填写评论
  SaveOutline,
  EyeOutline,    // 预览
  SettingsOutline, // 操作设置
  OptionsOutline   // 校压力
} from '@vicons/ionicons5'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { dialog } from '@/utils/feedback'
import { useAuthStore } from '@/store/useAuthStore'
import { useSettingsStore, resolveEffectiveChannel, RANGE_CHANNELS } from '@/store/useSettingsStore'
import { submitTaskResult, fetchDoneCount } from '@/api/task'
import { throttle } from '@/utils/debounce'
import { TEST_STATUS } from '@/constants/business'

const router = useRouter()
const auth = useAuthStore()
const settingsStore = useSettingsStore()
const activeKey = ref('')
const taskModalRef = ref()
const previewModalRef = ref()
const commentModalRef = ref()
const restartModalRef = ref()
const settingsModalRef = ref()
const reportQrModalRef = ref()
const monitorRef = ref()
const taskId = ref('')
const currentTask = ref(null) // 开始整定时选中的任务行
// 曲线峰值与合格判定（PressureMonitorNew 上报）
const peakInfo = ref({ peak: null, verdict: 'none' })
// 当前校验编号抓取的定压记录曲线（1~3 条，预览弹窗展示用）
const taskCurves = ref([])

const handlePeakChange = (info) => {
  peakInfo.value = info
}

const handleCurvesChange = (payload) => {
  taskCurves.value = payload?.curves || []
}

// 整定压力文本：有峰值显示峰值，否则 --（两位小数，与校验台一致）
const peakText = computed(() => {
  const p = peakInfo.value.peak
  return p === null ? '--' : `${Number(p).toFixed(2)} MPa`
})

// 判定染色：合格绿 / 不合格红 / 未判定默认
const verdictClass = computed(() => {
  if (peakInfo.value.verdict === 'pass') return 'verdict-pass'
  if (peakInfo.value.verdict === 'fail') return 'verdict-fail'
  return ''
})

// ================= 工作流顺序控制 =================
// 降压密封/填写评论/存盘按前置步骤控制：按钮不置灰（始终可点），但未满足条件时点击只弹提示并拦下，
// 不进入对应模式/不提交。整定压力抓满 3 次 → 降压密封 → 密封试验结束 → 填写评论 → 存盘。
const message = useMessage()
const sealDone = ref(false)     // 降压密封试验已结束（PressureMonitorNew 上报）
const commentDone = ref(false)  // 评论已填写确认（CommentFormModal 上报）

// 前置条件是否满足（仅用于点击时拦截提示，不再控制按钮置灰样式）
const isTabLocked = (item) => {
  if (item.name === 'seal') return taskCurves.value.length < 3
  if (item.name === 'comment') return !sealDone.value
  if (item.name === 'save') return !commentDone.value
  return false
}
const tabLockTip = (name) => {
  if (name === 'seal') return '请先完成 3 次整定压力曲线抓取'
  if (name === 'comment') return '请先进行降压密封试验并等待试验结束'
  if (name === 'save') return '请先填写评论并确认'
  return ''
}

// 已抓取的曲线条数：抓到第几次就显示到「第几次」，未抓时不显示任何字段
const capturedCount = computed(() => taskCurves.value.length)
// 中文序号（与校验台软件的「第一次/第二次/第三次」一致）
const CN_ORDER = ['一', '二', '三']

// 第 n 次抓取记录的峰值文本（未抓取显示 --）：两位小数，与校验台显示一致
const curveValueText = (n) => {
  const c = taskCurves.value.find((x) => x.no === n)
  if (!c || c.peak === null || c.peak === undefined) return '--'
  return `${Number(c.peak).toFixed(2)} MPa`
}

// 第 n 次抓取峰值的合格染色：与整定压力同一规则（要求整定压力 ±3%，超上限红 / 范围内绿 / 其余黑）
const curveVerdictClass = (n) => {
  const c = taskCurves.value.find((x) => x.no === n)
  const setP = Number(currentTask.value?.setPress)
  if (!c || c.peak === null || c.peak === undefined || !Number.isFinite(setP) || setP <= 0) return ''
  const peak = Number(c.peak)
  if (peak > setP * 1.03) return 'verdict-fail'
  if (peak >= setP * 0.97) return 'verdict-pass'
  return ''
}

// 传感器编号：与生效量程档位一致（量程1~5 → 编号1~5），选档规则与 Y 轴/信息填写共用
const sensorNo = computed(() =>
  resolveEffectiveChannel(settingsStore.autoRange, settingsStore.rangeChannel, currentTask.value?.setPress)
)

// 完成数量：当前操作员已完成（结果已提交）的工单数，后端数据库实时统计（GET /c/task/done）
// 进入首页加载一次，存盘成功后重新拉取
const doneCount = ref(0)
const loadDoneCount = async () => {
  try {
    const data = await fetchDoneCount()
    doneCount.value = data?.doneCount ?? 0
  } catch (e) {
    // 统计失败不阻塞主流程，保持现有数值
  }
}
onMounted(loadDoneCount)
const tabs = [
    { name: 'task', label: '任务栏', icon: ListOutline },
    { name: 'setPressure', label: '整定压力', icon: TrendingDownOutline },
    { name: 'seal', label: '降压密封', icon: LockClosedOutline },
    { name: 'comment', label: '填写评论', icon: CreateOutline },
    { name: 'save', label: '存盘', icon: SaveOutline },
    { name: 'preview', label: '预览', icon: EyeOutline },
    { name: 'settings', label: '操作设置', icon: SettingsOutline },
    { name: 'calibrate', label: '校压力', icon: OptionsOutline },
]
const getTask = (data) => {
  taskId.value = data.taskId
  currentTask.value = data.task || null
  // 开始整定后，「整定压力」进入选中状态，右侧数据面板随之展示
  activeKey.value = 'setPressure'
  // 新任务开始：重置工作流状态（密封/评论需重新走流程）
  sealDone.value = false
  commentDone.value = false
  // 获取当前任务相关数据：1. 整体传入（已实现）  2. 接口查询兜底
}

// 整定压力展示：空值显示 --
const formatPress = (val) => {
  if (val === null || val === undefined || val === '') return '--'
  return `${val} MPa`
}

// 重新校验：清零曲线峰值重新判定，并打开确认弹窗
const reverify = () => {
  monitorRef.value?.resetPeak()
  // 打开弹窗时传入已抓取的曲线条数，复选框按条数动态生成
  restartModalRef.value?.open(taskCurves.value.length)
}

// 重新校验弹窗确认：删除勾选的第 N 次曲线记录，PressureMonitorNew 自动恢复抓取补齐（全删则重新抓 3 次）
const handleRestartConfirm = (nos) => {
  monitorRef.value?.deleteCurves(nos)
}
// 存盘：收集评论表单 + 三次抓取峰值 + 曲线数据，提交后端进入待审核
const saving = ref(false)
const handleSave = async () => {
  if (!currentTask.value || saving.value) return
  const c = commentModalRef.value?.getData() || {}
  // 三次抓取记录的峰值（对应 workorder_result.testing_pressure1..3）
  const peaks = [1, 2, 3].map((n) => {
    const curve = taskCurves.value.find((x) => x.no === n)
    return curve && curve.peak !== null && curve.peak !== undefined ? Number(curve.peak) : null
  })
  // 压力表信息：表编号/有效期取第一张已登记表编号的行（压力表设定弹窗默认预填 15 行量程序列但无编号，
  // 不能盲取第一行）；量程固定取操作设置里生效的量程档位（自动量程→按任务选档，手动→所选档位），
  // 与推荐压力表量程/安装通道/传感器编号同一条规则
  const gaugeList = settingsStore.gauges || []
  const g = gaugeList.find((x) => x.num || x.num2) || null
  const effRange = RANGE_CHANNELS.find((c) => c.no === sensorNo.value)?.value
  // 曲线记录时长（秒）：抓取窗口 起点→结束，X 轴按「时间(s)」展示
  const curveDur = (c) => {
    if (!c?.startTime || !c?.endTime) return null
    const d = (Number(c.endTime) - Number(c.startTime)) / 1000
    return Number.isFinite(d) && d > 0 ? Math.round(d * 10) / 10 : null
  }
  const payload = {
    // 校验结果：合格/不合格（评论表单的结论）
    testStatus: c.isPass === 'fail' ? TEST_STATUS.FAIL : TEST_STATUS.PASS,
    // 三次整定压力实测值
    ...(peaks[0] !== null ? { testingPressure1: peaks[0] } : {}),
    ...(peaks[1] !== null ? { testingPressure2: peaks[1] } : {}),
    ...(peaks[2] !== null ? { testingPressure3: peaks[2] } : {}),
    // 检查项 / 介质温度 / 检查结论
    visualExamination: c.appearance || '',
    disassemblyInspection: c.disassembly || '',
    testMedia: c.medium || '',
    testTemprature: c.temp || '',
    // 泄漏量（气泡/min，评论表单「泄漏量」输入框；未填传空，记录报告按「■ 0 泡/min」默认样式展示）
    leakRate: (c.leakage ?? '').trim(),
    // 执行标准（评论表单多选确认后的拼接文本，落库供预览/记录报告展示）
    execStandard: c.standard || '',
    // 备注：只存备注原文（执行标准由 B 端固定展示，不再混进备注字段）
    note: c.remark || '',
    // 维护检修情况（多选项 + 详细说明，B 端详情按「；」拆分展示）
    maintenanceInfo: c.maintenanceInfo || '',
    // 要求整定/密封压力（工单要求值）
    setPress: currentTask.value.setPress ?? null,
    tightnessPress: currentTask.value.tightnessPress ?? null,
    // 压力表信息（量程 = 操作设置生效量程档位值，如自动量程下 3.85MPa 工单 → 10）
    pressureGaugeNum: g?.num || '',
    pressureGaugeLifespan: g?.life || '',
    pressureGaugeNum2: g?.num2 || '',
    pressureGaugeLifespan2: g?.life2 || '',
    pressureGaugeAccuracy: g?.accuracy || '',
    pressureGaugeRange: effRange != null ? String(effRange) : '',
    // 校验设备信息
    deviceSn: auth.deviceSn || '',
    // 三次抓取的曲线数据（数值数组，B 端详情曲线图直接解析渲染）+ 各条记录时长（秒）
    ...(taskCurves.value[0]?.points
      ? { curveData1: JSON.stringify(taskCurves.value[0].points), curveDuration1: curveDur(taskCurves.value[0]) }
      : {}),
    ...(taskCurves.value[1]?.points
      ? { curveData2: JSON.stringify(taskCurves.value[1].points), curveDuration2: curveDur(taskCurves.value[1]) }
      : {}),
    ...(taskCurves.value[2]?.points
      ? { curveData3: JSON.stringify(taskCurves.value[2].points), curveDuration3: curveDur(taskCurves.value[2]) }
      : {})
  }

  // 存盘确认：Naive UI 对话框（替代原生 confirm），确认后提交
  dialog.warning({
    title: '存盘确认',
    content: '确认存盘提交校验结果吗？提交后工单将进入后台待审核。',
    positiveText: '确认提交',
    negativeText: '取消',
    onPositiveClick: () => submitSave(payload)
  })
}

// 提交存盘（对话框确认后调用）
const submitSave = async (payload) => {
  saving.value = true
  try {
    const res = await submitTaskResult(taskId.value, payload)
    const savedOrderCode = currentTask.value.orderCode || res?.orderCode || ''
    loadDoneCount() // 完成数量：后端重新统计（提交后 +1）
    message.success(`校验结果已提交，工单 ${savedOrderCode} 进入待审核`)
    // 存盘成功 → 弹出报告二维码（扫码或点击打开 PDF 报告）
    if (res?.reportUrl) reportQrModalRef.value?.open(res.reportUrl, savedOrderCode)
    // 本单流程结束：清空当前任务与工作流状态，等待领取下一单
    taskId.value = ''
    currentTask.value = null
    activeKey.value = ''
    taskCurves.value = []
    peakInfo.value = { peak: null, verdict: 'none' }
    sealDone.value = false
    commentDone.value = false
  } catch (e) {
    message.error(e.message || '存盘失败，请重试')
  } finally {
    saving.value = false
  }
}

// 存盘按钮节流：首次点击立即弹确认框，冷却期（1.5s）内的连点/抖动点击直接丢弃，
// 避免连点弹出多个确认框、或确认后重复提交；与 submitSave 内的 saving 锁形成双保险。
const handleSaveThrottled = throttle(handleSave, 1500)

const handleOpenTaskModal = (item) => {
    // 工作流锁定：未满足前置步骤时提示并拦下，不进入该模式
    if (isTabLocked(item)) {
        message.warning(tabLockTip(item.name))
        return
    }
    // 校压力：触发实时曲线组件的零点校准逻辑（发 zeroCalibrate 指令给 Node 后端）
    if (item.name === 'calibrate') {
        monitorRef.value?.handleCalibrate()
        return
    }
    // 存盘：提交校验结果（不切换左侧图表模式，提交成功后清空当前任务）
    if (item.name === 'save') {
        handleSaveThrottled()
        return
    }
    activeKey.value = item.name
    switch (activeKey.value) {
        case 'task':
            taskModalRef.value?.open()
            break;
        case 'preview':
            previewModalRef.value?.open()
            break;
        case 'comment':
            commentModalRef.value?.open()
            break;
        case 'settings':
            settingsModalRef.value?.open()
            break;
        default:
            break;
    }

}

// 退出登录：清除会话并回到登录页
const handleLogout = () => {
  dialog.warning({
    title: '退出登录',
    content: '确认退出登录吗？',
    positiveText: '退出',
    negativeText: '取消',
    onPositiveClick: () => {
      auth.logout()
      router.replace('/login')
    }
  })
}
</script>
<style lang="scss" scoped>
/* 整页 100vh 纵向布局：工具栏 / 图表（弹性） / 底部按钮条 */
.home-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  box-sizing: border-box;
  background: #f5f5f5;
}

.top-toolbar {
  flex-shrink: 0;
  background: #4a5e76; /* 深蓝色背景 */
  padding: 10px 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.2);
}

.toolbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.tab-group {
  flex-wrap: wrap;
  row-gap: 4px;
}

.tool-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #b0c4de; /* 浅灰蓝色文字 */
  cursor: pointer;
  padding: 8px 16px;
  border-radius: 6px;
  transition: all 0.2s;
  gap: 6px;

}

.tool-btn span {
  font-size: 13px;
}

/* 悬浮状态 */
.tool-btn:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.1);
}

/* 选中（激活）状态：高亮底色 + 亮白文字 */
.tool-btn.active {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.2);
  //border-bottom: 3px solid #1890ff; /* 底部加个蓝条，更有工业软件的感觉 */
}

.user-area {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  font-size: 13px;
}

.user-label {
  color: #8fa6bf;
}

.user-name {
  color: #ffffff;
}

.user-divider {
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.25);
}

.logout-btn {
  padding: 5px 12px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 4px;
  background: transparent;
  color: #e7eef6;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.2s;
}

.logout-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.6);
}

/* 压力监控组件：占满工具栏与底部按钮条之间的全部空间 */
.pressure-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.foot {
  flex-shrink: 0;
  min-height: 20px;
  display: flex;
  align-items: center;
  padding: 2px 20px 4px;

  p {
    color: #000; /* 默认黑色，合格变绿、不合格变红 */
    margin: 0;
    font-size: 13px;
  }

  /* 整定压力判定染色 */
  p.verdict-pass { color: #52c41a; }
  p.verdict-fail { color: #f5222d; }
}

/* 重新校验按钮列：按钮在上，传感器编号/完成数量两行小字在下 */
.reverify-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
}

.foot-meta {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: #555;
  line-height: 1.4;
  white-space: nowrap;
}
</style>
