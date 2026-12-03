/**
 * 业务枚举常量（与 B 端 admin-system/src/store/business.js 口径保持一致）。
 *
 * 数据存储层（workorder_result.test_status / maintenance_info）为中文口径，
 * 为兼容历史数据，常量的「值」保持中文、命名用英文。
 * 代码中禁止裸写这些中文字面量做判断，一律引用本文件导出的常量。
 */

/** 检验状态（testStatus）枚举 */
export const TEST_STATUS = Object.freeze({
  PASS: '合格',
  REPAIRED_PASS: '维修后合格',
  FAIL: '不合格'
})

/** 维护检修情况枚举（匹配口径，为存储完整文本的子串，兼容短口径历史数据） */
export const MAINTAIN_ITEM = Object.freeze({
  DISASSEMBLE_CLEAN: '解体、清洗、除锈',
  DEGREASE_FIRST: '先脱脂',
  DISASSEMBLE_PASS: '经解体检查合格',
  OTHER: '其他'
})

/** 维护检修情况存储口径（C 端评论表单写入 maintenance_info 的完整文本，多项以「；」拼接） */
export const MAINTENANCE_TEXT = Object.freeze({
  DISASSEMBLE_CLEAN: '解体、清洗、除锈',
  DEGREASE_FIRST: '请在投入运行时先脱脂',
  DISASSEMBLE_PASS: '经解体、清洗、检查合格',
  OTHER: '其他'
})

/** 维护检修「其他」项未填写时的占位文案 */
export const MAINTAIN_OTHER_EMPTY = '其他：暂无'

/** 单条曲线未判定（无峰值或无整定压力时的兜底文案） */
export const VERDICT_PENDING = '待判定'
