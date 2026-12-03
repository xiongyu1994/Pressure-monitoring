// src/api/task.js
// C 端任务接口封装（对位 admin-system 后端 /c/task/*）。
// GET /c/task/list?custName=&idNo=&orderCode=&page=&limit=
// 返回 { list, total, page, limit }，list 字段见 capi.php 的 api_c_task_list。
import { useAuthStore } from '@/store/useAuthStore'
import { apiGet, apiPost, isRemoteAuth } from './auth'
import { TEST_STATUS } from '@/constants/business'

// 本地演示数据（未配置后端时使用）
const MOCK_TASKS = [
  { id: 1, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113298', setPress: '0.02', tightnessPress: '0', diameterNominal: '80', seatSize: '', workingPress: '0.01', idNo: 'SFV-2026-101', status: 'wait', inspector: '' },
  { id: 2, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113297', setPress: '0.02', tightnessPress: '0', diameterNominal: '80', seatSize: '', workingPress: '0.01', idNo: 'SFV-2026-102', status: 'wait', inspector: '' },
  { id: 3, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113295', setPress: '0.05', tightnessPress: '0.02', diameterNominal: '10', seatSize: '', workingPress: '0.03', idNo: 'SFV-2026-103', status: 'wait', inspector: '' },
  { id: 4, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113294', setPress: '0.05', tightnessPress: '0.02', diameterNominal: '10', seatSize: '', workingPress: '0.03', idNo: 'SFV-2026-104', status: 'wait', inspector: '' },
  { id: 5, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113293', setPress: '0.80', tightnessPress: '0.72', diameterNominal: '15', seatSize: '', workingPress: '0.70', idNo: 'SFV-2026-105', status: 'inspection', inspector: '张校验' },
  { id: 6, custName: '松滋市凯迪阳光生物能源开发有限公司', vavleModel: '弹簧式', orderCode: '2026113292', setPress: '0.70', tightnessPress: '0.63', diameterNominal: '15', seatSize: '', workingPress: '0.70', idNo: 'SFV-2026-106', status: 'wait', inspector: '' },
  { id: 7, custName: '公安县兴成燃气有限公司', vavleModel: '弹簧式', orderCode: '2026113120', setPress: '27.50', tightnessPress: '24.75', diameterNominal: '15', seatSize: '', workingPress: '24.00', idNo: 'SFV-2026-107', status: 'wait', inspector: '' },
  { id: 8, custName: '公安县兴成燃气有限公司', vavleModel: '弹簧式', orderCode: '2026113119', setPress: '3.90', tightnessPress: '3.51', diameterNominal: '25', seatSize: '', workingPress: '3.50', idNo: 'SFV-2026-108', status: 'inspection', inspector: '张校验' }
]

export async function fetchTaskList({
  custName = '',
  idNo = '',
  orderCode = '',
  page = 1,
  limit = 20
} = {}) {
  // 本地演示模式：假数据 + 前端过滤分页
  if (!isRemoteAuth) {
    const match = (value, keyword) =>
      !keyword || String(value || '').toLowerCase().includes(keyword.toLowerCase())
    // 与远程列表一致：只展示待检验/检验中（audit 等后续状态已离开 C 端流程）
    const filtered = MOCK_TASKS.filter(
      (t) =>
        (t.status === 'wait' || t.status === 'inspection') &&
        match(t.custName, custName) &&
        match(t.idNo, idNo) &&
        match(t.orderCode, orderCode)
    )
    const start = (page - 1) * limit
    return {
      list: filtered.slice(start, start + limit),
      total: filtered.length,
      page,
      limit
    }
  }

  const auth = useAuthStore()
  return apiGet(
    '/c/task/list',
    { custName, idNo, orderCode, page, limit },
    auth.token
  )
}

// 领取任务（开始整定时调用）：wait → inspection，后端同时把 inspector 记为操作员姓名
// 返回 { orderCode, status }；他人已领取时后端会报错
export async function claimTask(id) {
  if (!isRemoteAuth) {
    // 本地演示模式：直接把对应假数据标记为检验中
    const t = MOCK_TASKS.find((item) => item.id === id)
    if (t) {
      t.status = 'inspection'
      t.inspector = t.inspector || '操作员'
    }
    return { orderCode: t?.orderCode || '', status: 'inspection' }
  }
  const auth = useAuthStore()
  return apiPost('/c/task/claim', { id }, auth.token)
}

// 退回任务：检验中 → rejected（B 端校验退回页可见，可重新提交回待检验）
// 返回 { orderCode, status }；原因必填，他人领取的单不可退
export async function rejectTask(id, reason) {
  if (!isRemoteAuth) {
    // 本地演示模式：把对应假数据标记为退回
    const t = MOCK_TASKS.find((item) => item.id === id)
    if (t) t.status = 'rejected'
    return { orderCode: t?.orderCode || '', status: 'rejected' }
  }
  const auth = useAuthStore()
  return apiPost('/c/task/reject', { id, reason }, auth.token)
}

// 存盘：上传校验结果，工单进入后台待审核（audit），后端落 workorder_result 表并更新工单状态
// payload 字段见 capi.php api_c_task_result 的 resultFields 白名单（camel / snake 均可）
export async function submitTaskResult(id, payload) {
  if (!isRemoteAuth) {
    // 本地演示模式：直接把对应假数据标记为待审核（C 端任务列表只展示 wait/inspection，等效"已提交"）
    const t = MOCK_TASKS.find((item) => item.id === id)
    if (t) t.status = 'audit'
    return { orderCode: t?.orderCode || '', status: 'audit' }
  }
  const auth = useAuthStore()
  return apiPost('/c/task/result', { id, ...payload }, auth.token)
}

// 完成数量：当前操作员已完成（结果已提交）的工单数，后端实时统计（GET /c/task/done）
export async function fetchDoneCount() {
  if (!isRemoteAuth) {
    // 本地演示模式：统计 MOCK 里已离开流程的任务数
    return { doneCount: MOCK_TASKS.filter((t) => t.status !== 'wait' && t.status !== 'inspection').length }
  }
  const auth = useAuthStore()
  return apiGet('/c/task/done', {}, auth.token)
}

// 历史校验记录（校验记录预览弹窗）：默认按校验时间倒序，第一条即最近一次校验记录
// GET /c/history/list?orderCode=&custName=&dateStart=&dateEnd=&page=&limit=
// 返回 { list: [{ id, orderCode, inspectorTime, 设备信息…, curves: [{ no, peak, points }] }], total, page, limit }
export async function fetchHistoryList({
  orderCode = '',
  custName = '',
  keyword = '',
  dateStart = '',
  dateEnd = '',
  page = 1,
  limit = 50
} = {}) {
  if (!isRemoteAuth) {
    // 本地演示模式：用假数据合成 2 条历史记录（正弦曲线 101 点）
    const mockCurve = (peak) =>
      Array.from({ length: 101 }, (_, i) => {
        const x = i / 100
        return Number((peak * Math.sin(Math.PI * Math.min(x * 1.2, 1))).toFixed(3))
      })
    const list = MOCK_TASKS.filter((t) => t.status === 'audit').slice(0, 2).map((t, idx) => ({
      id: 9000 + idx,
      orderCode: t.orderCode,
      inspectorTime: `2026-11-2${3 - idx} 15:0${idx}:00`,
      inspector: t.inspector,
      custName: t.custName,
      equipType: '安全阀',
      vavleType: t.vavleModel,
      vavleModel: t.vavleModel,
      workingPress: t.workingPress,
      setPress: t.setPress,
      tightnessPress: t.tightnessPress,
      manufacturer: '--',
      workingMedia: '蒸汽',
      pressClassRangeMin: '0.5',
      pressClassRangeMax: '0.7',
      testMedia: '空气',
      testStatus: TEST_STATUS.PASS,
      note: '',
      curves: [1, 2, 3].map((no) => ({ no, peak: Number(t.setPress) || 0.8, points: mockCurve(Number(t.setPress) || 0.8), dur: 12.4 + no * 0.7 }))
    }))
    const match = (v, k) => !k || String(v || '').toLowerCase().includes(k.toLowerCase())
    const filtered = list.filter((r) => match(r.orderCode, orderCode) && match(r.custName, custName)
      && (!keyword || match(r.orderCode, keyword) || match(r.custName, keyword)))
    return { list: filtered, total: filtered.length, page: 1, limit }
  }
  const auth = useAuthStore()
  return apiGet('/c/history/list', { orderCode, custName, keyword, dateStart, dateEnd, page, limit }, auth.token)
}
