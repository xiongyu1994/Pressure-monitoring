// src/utils/feedback.js
// 全局可用的 Naive UI 离散消息/对话框（不依赖组件树里的 n-message-provider / n-dialog-provider）
// 组件里直接 `import { message, dialog } from '@/utils/feedback'` 使用，
// 避免挂在 window 上的全局对象因模块加载顺序/HMR 问题丢失导致静默失效。
import { createDiscreteApi } from 'naive-ui'

const { message, dialog } = createDiscreteApi(['message', 'dialog'])

export { message, dialog }
