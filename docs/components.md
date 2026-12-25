# 方法与行为契约

## 作用域与参数

`bindTheme(scope, configuration)` 要求显式元素和完整的 `{mode,variables,light,dark,required}`。mode 为 light/dark/system；其余参数和 CSS 变量名称全部由调用程序定义。公共库没有颜色槽位表或固定设计 token。

- variables 为调用方通用 CSS 变量；light/dark 为调用方分别提供的变量表，两者键名必须一致。
- required 为调用方声明的必要变量清单；缺参在写入前报错，没有默认值兜底。
- 返回实例的 setMode 切换当前作用域；system 只根据该元素所属窗口的明暗偏好选择调用方给出的表，不读取系统强调色。
- update 接受完整的 variables/light/dark/required，先验证后替换；输入在绑定时复制，不保留供调用方修改的对象引用。
- dispose 移除本实例监听并恢复该元素原有变量、优先级和主题属性。重复释放安全。
- 同一元素的重复绑定报错，避免两个配置互相覆盖。不同元素使用不同实例；不修改父节点或其他节点。嵌套容器应自行声明完整所需变量，避免 CSS 自然继承被误认为共享状态。
- setTheme(mode,scope) 只操作已经绑定的显式作用域；setDensity(name,scope) 只设置调用方的密度名称，尺寸由调用方 CSS 决定。

`bindStyles(element,properties)` 要求显式元素和显式 CSS 属性值，返回 update/dispose。它不产生样式表，也不提供模糊、阴影、边框或任何默认参数；只写该元素，销毁时恢复原值。

`animateElement(element,{keyframes,timing,reducedMotion})` 要求显式起止关键帧、duration/delay/easing/iterations/direction/fill 和减少动效策略 system/reduce/allow。没有动作预设或时间默认值。每次调用返回独立 animation、finished、cancel、dispose。finished 是稳定的 Promise<boolean>：自然完成为 true，取消为 false；系统减少动态效果切换到零时长执行时仍等待最终动画，不将旧动画的取消误认为完成。完成与取消均移除媒体监听，不恢复被调用方取消的动画。animation 指向当前底层动画，跨系统偏好切换的生命周期应等待 finished。

`createMotionController(scope)` 管理一个显式容器内、按调用方字符串 key 区分的动画。play(key,target,configuration) 按调用方关键帧播放；retarget 使用同一完整配置，但先读取首帧中声明的样式属性的当前计算值，再替换本通道旧动画，让反向操作延续当前画面。offset/easing/composite 等关键帧元信息不作为样式读取；调用方应显式声明要续接的首帧属性。

控制器只接受 scope 本身或后代元素，不修改传入配置。缺参、越界目标和无效浏览器时序不能取消已有工作。cancel(key)、cancelAll()、dispose() 仅清理本控制器；旧动画的完成回调不能取消新动画。明确要求 fill:forwards/both 的终态保留至调用方取消、替换或销毁；无终态填充的动画完成后释放。控制器不写入持久样式，语义状态和最终布局由调用方负责。

## 组件行为

分层玻璃材质由 `bindGlassMaterial` 绑定到已有组件，全部参数、降级样式与目标均须显式提供。见 [材质契约与来源](glass-material.md)。

调用 defineElysiumElements() 后可使用以下无样式元素。原生 button/input/progress/table 等直接使用浏览器语义，不存在额外按钮样式包。

| 元素 | 调用方提供 | 公共行为 |
| --- | --- | --- |
| eu-segmented | button[value]、标签、内容、全部外观 | radiogroup、方向键/Home/End、跳过禁用项、eu-change |
| eu-floating-control | aria-label、data-eu-trigger 按钮、data-eu-panel、内容与全部外观 | expand/collapse、Esc、外部点击关闭、焦点、eu-toggle |
| eu-dialog | 原生 dialog、可访问名称、内容与全部外观 | show/close、原生模态、Esc、焦点恢复、eu-close |

组件不注入 CSS、颜色、尺寸、文本业务数据或动画。界面文案归调用方；标签必须由调用方提供。行为事件数据与实例元素相关，不存在全局选中项或全局业务状态。

`eu-segmented.value` 为受控值，允许在子项尚未挂载或用户交互禁用时同步；不会因此伪造用户事件。可选 `toggle-on-selected` 只在两个可用选项时，让指针点击当前项切到另一项，默认行为不变。`data-eu-input` 标记 pointer / keyboard / programmatic，供调用方选择即时键盘反馈；公共库不定义动画。

`bindInteractionPolicy(scope,{contextMenu,selection,editableSelector})` 要求显式容器、布尔右键策略、native / editable-only 选择策略和编辑目标选择器。只注册本容器的 contextmenu / selectstart 监听，不修改 CSS 或系统设置。编辑目标必须属于本容器；输入配置复制后使用，重复绑定拒绝，dispose 只移除本实例监听。应用自行配置文字选择样式与原生宿主菜单行为。

## 下拉选择与可编辑建议

可选 `omitSelected:true` 用于当前值保留在触发按钮的旧版一体下拉：普通列表仅列出其他选项，可编辑建议仍包含当前匹配项。未提供时保持原行为。选择新值后下次展开更新列表；未变化的快速重开保留原节点，键盘导航只访问实际可见选项。

bindSelect(elements,configuration) 接受显式 root/control/trigger/popup/listbox 与可选 toggle，全部必须属于同一调用容器。popup 使用原生 Popover 顶层，保留调用容器的样式继承；公共方法不移入全局节点、不注入样式。

configuration 必须提供 label/value/options/editable/disabled、geometry 的 gap/inset/maxHeight，以及 typeaheadMilliseconds；均不提供预设。选项为 value/label/disabled，输入复制后使用，缺参或重复值在写入前报错。尺寸仅由调用者几何参数与真实 DOM/视口测量计算。

返回 open/close/update/dispose 与只读 expanded。支持方向键、非编辑模式 Home/End 与键入定位、Enter 确认、Esc 取消、Tab/外部点击关闭、跳过禁用选项；输入法组合期间不处理快捷键。可编辑模式允许任意文本，建议列表可筛选，不自动提交用户输入。

每次有效定位发送 eu-select-layout（height、placement:top/bottom），height 是视口与调用方上限约束后的测量高度，调用方可用于真实外壳伸缩。向上展开使用 bottom 定位，尺寸变化时靠近控件的一边固定。listbox 自身提供 overflow-y:auto/scroll 时，键盘导航滚动 listbox；否则沿用 popup 滚动。普通下拉快速重开不重建选项节点，选定项的 aria-selected 即时同步。

当弹层包含覆盖触发区的统一材质或列表裁切层时，调用方可传入 `geometry.measureListbox: true`，以选项容器的滚动高度为定位依据。列表容器应包含选项占用的全部纵向空间。未启用时沿用 popup 的滚动高度。

选定时在 root 发送 eu-select-change（value/previousValue/source），展开状态发送 eu-select-toggle（expanded）。焦点始终保留在组合框，aria-activedescendant 关联当前选项。滚动/缩放/尺寸变化时重新定位，空间不足向上展开，卸载移除监听和定位样式并恢复属性。只响应本实例内容，不保存账号、模型或业务数据。

选项的外观和动效由应用提供。可通过 `animateElement` 执行自定义动画。

### 下拉收起生命周期（3.0.0-preview.3）

过渡可选 `collapseTailOpacity`，必须由调用者显式提供零至一之间的数值。为连贯圆角外框传 0 时，扩展表面在高度低于实际连接圆角后开始退场，在不足实测伪元素描边宽度前达到目标透明度，避免压缩的底边与恢复的控制框圆角叠画。快速重开从当前透明度恢复到绑定前的 CSS 透明度。不提供时不增加透明度动画。外框绘制于 popup::after 时，此原语读取实际边宽，不保存颜色或默认描边预设。

玻璃弹层可同时提供 `collapseTailTarget`，指向 popup 内独立的外边线元素。目标必须属于此 popup 且不能是 popup 本身，同时必须显式提供 collapseTailOpacity；校验在创建效果前进行。此时透明度动画仅作用于边线，popup 只执行高度裁切，避免整体透明度动画隔离内部的 backdrop-filter，导致覆盖后背景模糊延后出现。描边宽度从指定目标读取，快速重开和销毁仍遵循原生命周期。不提供新目标时保留旧行为。

可选 `collapseTailHeight` 由调用方显式传入正数，单位为 CSS px。收起动画从当前呈现高度开始，进入指定高度后直接到零高度并隐藏，避免亚像素玻璃条参与绘制。实际关闭仍由原有关闭事件协调，快速重开时恢复可见性。

收起完成会在 hidePopover、hidden 和关闭标记清理后从 root 发送 `eu-select-closed`。事件只表示本次真实隐藏，快速重开所废弃的旧关闭不发送。动画填充应保持到此事件后再释放，避免 waitUntil 完成到实际隐藏之间恢复原始高度/边框而闪线。bindSelectTransition 已接入该收尾顺序；销毁也会释放自身动画。

`bindSelectTransition({root,control,popup,listbox},{expandTiming,collapseTiming,reducedMotion})` 将现有 Select/Chat 连贯伸缩方法提炼为公共执行方法，应先于 bindSelect 绑定。完整时序由调用者提供，绑定复制输入，不包含时长、颜色或尺寸预设。监听本 root 的 eu-select-layout/toggle，以测量高度执行真实外框伸缩，并按照控制框实际圆角协调连接边，向上展开时连接方向反转。关闭时同步登记 waitUntil，快速重开从当前高度续接并使旧回调失效；dispose 解除监听和本实例动画。重复绑定拒绝。

统一材质与描边覆盖触发区和列表时，传入 `animateControlEdge: false`，由调用方以持续伸缩的外轮廓绘制圆角和描边。公共过渡继续执行高度动画、中断续接与退出协调。

调用方为 control/popup 提供相同底色与边界、gap:0 及按 placement 改变的连接边圆角；popup 用 overflow:hidden 裁切真实伸缩外框，listbox 自身限高并滚动。颜色、圆角值、间隔和可选项外观留在产品。这里高度动画承担原有连贯外壳的实际几何变化，不用纵向 scale 缩放文字。系统减少动态效果沿用公共执行器的即时策略。

收起时逻辑状态、aria-expanded 与焦点立即更新，弹层设置 inert/aria-hidden，不再接受选择。eu-select-toggle 的 expanded:false 事件提供 waitUntil(promise)，调用方在事件处理期间同步注册自己的收起工作；全部完成或取消后才隐藏 Popover。没有注册则立即隐藏。公共库不提供动画、时长或延迟预设。

快速重开使旧的完成回调失效；dispose 强制隐藏并解除归属，不等待调用方 Promise。调用方负责取消自己的动画、处理减少动态效果和卸载。所有收起状态均属于当前绑定，不影响其他控件或调用者。

## 应用页签与停靠栏

输入来源通过激活按键记录、pointerType 和点击计数区分；click.detail=0 本身不证明来自键盘。真实 Enter/Space 激活及方向键属于 keyboard，指针激活属于 pointer，其余零计数调用属于 programmatic，避免消费方误用键盘即时反馈策略而跳过指针/程序驱动的选中背景移动。

`bindTabs({root,tablist},configuration)` 把调用方现有的按钮与面板关联为 tablist/tab/tabpanel。配置完整提供 `items:[{value,tab,panel,disabled}]`、`value`、`label`、`orientation:horizontal|vertical`、`activation:automatic|manual`、`direction:ltr|rtl`。按钮和面板必须属于 root，按钮属于 tablist，面板不包含 tablist 或其他面板；每个按钮和面板必须已有文档内唯一 ID。选中项必须存在且可用。

返回只读 value、select(value)、update(configuration)、dispose()。方向键按布局方向及 RTL 移动，Home/End 定位首尾，禁用项被跳过。automatic 同步选中，manual 只移动焦点，Enter/Space 沿用原生按钮激活。输入法组合与带修饰键操作保持原生行为。每次变化从 root 发送 `eu-tab-change:{value,previousValue,source}`；update 用于受控同步，不伪造变化事件。嵌套 World 页签与外层应用停靠栏分别绑定，消费事件时应检查 event.target，避免冒泡混淆。

未选面板设置 hidden/inert，节点保留，不清空输入值。切换会隐藏当前焦点所在面板时，焦点回到新选项。完整 update 可增删项目，调用方显式提供可用的后继选中值；被移除的按钮/面板恢复绑定前属性。更新后的已打开应用清单、关闭操作、路由、数据加载和跨刷新持久化属于产品。绑定复制项目清单，不修改传入配置；dispose 恢复所有已接管属性并移除事件。

采用 [WAI-ARIA Tabs Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) 的角色、关联和键盘语义。automatic 适合面板已挂载、可即时显示的情况。系统主菜单的路由链接应继续使用原生 a 与 aria-current，不应为套用样式改成单选框或页签。

## 异步操作

`bindAsyncAction(button,{action,disabled})` 接受原生按钮、显式 action(signal) 和禁用状态。点击立即进入 pending，设置 disabled、aria-busy 和 data-eu-action，阻止默认提交及重复调用。action 可以同步返回或返回 Promise；按钮文字、图标、状态说明和接口请求由产品提供。键盘沿用原生按钮语义。

返回 state、run()、cancel()、update(configuration)、dispose()。run 总是以 `{status:'success',value}`、`{status:'error',error}`、`{status:'cancelled'}` 或 `{status:'ignored'}` 完成，失败不会形成未处理拒绝。pending/success/error/cancelled 分别发送 `eu-action-state`，成功携带 value，失败携带 error。调用方使用 role=status/aria-live 就地展示结果。

cancel 发送本地 AbortSignal，立即结束等待；不遵从 signal 的旧工作晚返回也不能覆盖新状态。它不代表撤回已提交的服务端变更。完整 update 先校验，替换配置并取消旧工作；非法更新不取消正在执行的操作。dispose 静默取消本地工作、恢复原属性。这里的取消能力用于请求生命周期，不要求产品展示“放弃更改”或网络回滚按钮。

## 选中背景

目标以显式 root 为定位父元素时，终点使用 offsetLeft/offsetTop/offsetWidth/offsetHeight 的布局矩形，避免按压 scale 的临时视觉尺寸变化让观察器重定位并取消滑动。背景自身仍按当前呈现矩形测量，支持中途改向。其他定位结构沿用相对视口测量；需要排除目标自身按压变换时，应让 root 成为定位父元素。

`bindSelectionIndicator({root,indicator},{target,timing,reducedMotion})` 测量显式 target 的位置、宽高，让一个独立空背景对齐选项。target 可为 null。root 由调用方设置为定位容器，indicator 使用 absolute、border-box，且不带其他 transform；图标和文字放在按钮内，不能放进 indicator。圆角、颜色、阴影、玻璃与完整时序仍由调用方提供。

返回 update、refresh、dispose。最终 left/top/width/height 一次写入，再使用变换表现位移和尺寸过渡，仅动画 transform，不逐帧修改布局，也不缩放标签。快速更新先读取当前呈现矩形，从该位置续接；ResizeObserver 和容器滚动按需刷新，没有空闲循环。resize/refresh 即时定位；非尺寸变化导致的重排由调用方调用 refresh。支持正常布局、滚动、边框及轴向缩放，不支持旋转/倾斜容器。

键盘事件的 source=keyboard 时由消费方传 reducedMotion=reduce，直接定位，不创建移动动画。system 跟随系统偏好，allow 明确允许动画。dispose 取消待处理帧、观察器和动画，恢复原有几何样式与 hidden 属性。绑定不包含任何时长或缓动默认值。

## 顶层提示（3.0.0-preview.8）

`bindNotice({root,content,dismiss},{duration,enter,exit})` 要求拥有内容及关闭按钮的显式 HTMLElement 容器、原生 Popover 支持、正数停留时长及完整公共动画配置。返回 show、dismiss、update、dispose。所有外观、位置、消息、ARIA 与配色由消费程序提供；绑定只协调非模态顶层、计时、动画及清理。

show 重置计时且不移动焦点；鼠标悬停或内部焦点暂停剩余停留时间。dismiss 从当前呈现状态执行退出，完成后才隐藏。退出期间重新 show 会取消旧完成回调，旧动画不能隐藏新消息。系统减少动态效果沿用公共执行器即时策略。销毁释放计时、监听与动画，恢复原 popover/hidden。非法配置在写入前拒绝，输入经复制保存，多个实例互不影响。这是单提示生命周期接口，不承诺通知队列或全局单例。
