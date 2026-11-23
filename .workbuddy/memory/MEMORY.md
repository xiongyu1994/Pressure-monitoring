# 项目长期记忆（Pressure-monitoring）

## 后端代码规范（用户明确要求，2026-11-20）
- 后端（B 端 + C 端服务端代码）**只在源码项目** `C:\Users\24938\WorkBuddy\2026-11-13-14-29-06\admin-system\api` 里修改；C 端代码（capi.php 等）与 B 端同等对待，都放源码项目。
- `D:\phpstudy_pro\WWW\inspection-api` 只是**部署副本**（phpstudy 运行目录）。源码改完后需同步到部署目录才生效（PHP 无 opcache，覆盖文件即生效）。当前两边 capi.php 已一致。
- 部署目录有两处旧残留（未被引用，不影响运行）：根下旧版 `fee.php`（源码 `controllers/fee.php` 为新版，含 signImg/signTime 等字段）；`controllers/index.php`（旧入口残留，真实入口是根 `index.php`）。

## 系统架构速查
- 本项目：Vue3+Vite+Electron 压力监控客户端（C 端设备操作员）；后端 PHP+phpstudy（MySQL inspection 库）。
- 登录走 `POST /c/login`（c_user 表，checker01/123456），token 7 天；任务列表 `GET /c/task/list`（workorder 表）。
- 前端配置 `.env.local` 的 `VITE_API_BASE=http://localhost/inspection-api`（已 gitignore）。
- 模拟压力：server.js 顶部 `SIMULATE_PRESSURE=true`（正弦波 0→1→0，周期 SIM_PERIOD=100s）；传感器接好后改 false。
- 曲线抓取：整定压力模式按峰值触发（确认回落即抓），每单号 3 条；峰值居中铺满 0~100；抓取纯后台进行不打断实时曲线；重新校验弹窗可勾删某次记录并自动补抓。
- Y 轴量程：操作设置未勾自动量程→手动档位固定（量程2→4MPa）；勾自动量程→按任务 pressClassRangeMax 选最小覆盖档（0.50~0.70→量程1/1.6）；操作设置弹窗单选联动显示生效档位。（此规则决定「推荐压力表量程 / 安装通道 / 传感器编号」，不决定实时曲线 Y 轴）
- 实时曲线 Y 轴（2026-11-23 对齐校验台录屏）：0 基线 + 峰值棘轮——下界 0（负漂移 <-0.05 才跟随），上界 = 本次最高压力×1.05 取整 0.1，只升不降；5 等分刻度（step=跨度/5 + 格内 5 小刻度）；仅在轴范围变化时 setOption；切任务 / 重新校验时复位。

## 报告 PDF / 二维码（2026-11-23）
- 存盘成功：C 端弹二维码弹窗（ReportQrModal），二维码指向 `http://<局域网IP>/inspection-api/report.php?code=检验编号`；报告内嵌二维码同地址（扫码即报告本身，仿照参考站 cloud.shkfjxc.cn）。api_c_task_result 响应带 reportUrl。
- 模板方案：tpl_check_report_v2.docx 由 lib/build_tpl_v2.php（Word COM）一次性改造——图片占位符处预置固定占位图，映射固定：word/media/image1.png=二维码、image3.png=签名、image2.png=机构章（勿动）。运行时 report.php 仅 ZipArchive 覆盖 media + 替换文本占位符。
- 转换链路：Apache(php-cgi) 下 WPS/Word COM 激活失败（0x80040154，WPS 32 位只注册在 WOW6432Node，64 位链路不通）→ 必须走计划任务 worker：_queue/*.job → schtasks /Run InspectionPdfWorker → lib/convert_task.vbs 隐藏启动 lib/convert_worker.php（COM 用 KWPS.Application；导出失败回退 SaveAs2 17）。任务由 report.php 首次调用自动创建，"仅在用户登录时运行"——服务器须保持桌面登录。WPS 升级换版本目录后需更新 CLSID LocalServer32 路径。
- 电子签：sys_user.sign 有图则嵌入签名区，无图透明占位覆盖留空（周宽暂无签名）。
