# 显式玻璃材质

`createLiquidGlassDisplacementMap({width,height,cornerRadius,edgeWidth,strength,interiorStrength,waves})` 在原边缘向量上组合连续的内部曲面位移。新增两个参数均必须显式提供：interiorStrength 为 0–1，waves 为大于 0 且不超过 8 的有限数。interiorStrength 为 0 时与原边缘方法的字节结果相同；输出可直接交给现有 bindGlassRefraction。公共库不提供光学数值或配色预设，内部曲面也不代表原生光线追踪着色器。散射光层可由调用方通过 bindStyles 显式提供，再与既有材质组合。

`bindGlassMaterial({root,surface,lens,light},configuration)` 用于给已有组件绑定分层材质和局部交互。所有层必须属于显式 root，且 surface / lens / light 必须是不同元素。公共库不创建全局节点、图片或样式表，不含颜色、模糊量、圆角、阴影、时长或曲线预设。

调用方必须提供 surface、lens 样式映射，fallback.surface / fallback.lens 不透明替代样式，lighting.idleX / idleY 归一化光照位置，以及 press.scale、完整 timing 和 reducedMotion 策略。输入被复制，绑定期间不修改调用参数。材质与几何无关，组件尺寸、定位、层叠和选择指示器的移动由调用方显式布局或已有组件行为管理。

材质会根据 backdrop-filter 支持、forced-colors 和 prefers-reduced-transparency 自动选择透光或不透明样式；完全不支持的 backdrop-filter 属性不写入。减少动态效果时关闭指针追光和按压形变。指针追光每帧只更新本实例 light 的 background-position，无持续空闲循环；按压通过公共 createMotionController 从当前状态续接，pointerup / leave / cancel 释放。按钮文字放在独立内容层，避免被材质层缩放或模糊。

返回 mode（glass / opaque）、update(configuration)、dispose()。缺少参数或无效目标会在绑定前拒绝。update 校验失败保留旧配置，dispose 取消待处理帧和动画、移除事件与媒体监听、恢复原样式和材质标记，不影响其他实例。程序销毁或组件卸载必须调用 dispose。

材质设计术语参考 [HarmonyOS 沉浸光感设计指南](https://developer.huawei.com/consumer/cn/doc/design-guides/immersivelight-0000002612101053) 和 [HDS 材质接口](https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ui-design-hds-component-material)。

这是 Windows WebView 的设计适配：用透明分层、背景模糊、局部高光与轻微形变表达沉浸光感。未调用鸿蒙 ArkUI / HDS 原生渲染器，也不宣称复刻其未公开的光学着色器。实际色值和参数留在调用程序，不把示例参数变成公共预设。

测试覆盖配置复制、双实例、快速按压续接、指针离开复位、低能力环境、减少透明度 / 动态效果、无效更新和销毁。消费者还需在实际背景上检查文字对比度、焦点和悬浮层的内容遮挡。

## 圆角边缘位移

`createGlassDisplacementMap({width,height,cornerRadius,edgeWidth,strength})` 按圆角矩形的距离与法线生成 `{width,height,data:Uint8ClampedArray}`。width/height 是正整数，总像素不超过 16777216；cornerRadius 在零至短边一半，edgeWidth 在零至短边一半且不含零，strength 在零至一。全部显式提供，超界直接报错。R/G 通道表达 X/Y 位移，B 为中性值，A 为不透明。中心与轮廓外保持中性，边缘按连续函数产生位移；字节编码存在约半个量化单位误差，不是物理光线追踪。

消费者自行将字节写入自己创建的 canvas 并编码图片，库不创建全局节点或持有图片缓存。不同调用得到独立数据，修改结果不会影响另一个实例。

`bindGlassRefraction({root,filter,map,displacement},{mapURL,scale,xChannel,yChannel,enabled})` 绑定调用方已有 SVG filter、feImage 和 feDisplacementMap。图必须属于 root，两个原语属于 filter；接口仅接管 feImage.href，以及位移原语的 scale/xChannelSelector/yChannelSelector。通道显式指定 R/G/B/A，scale 是有限数值。图的 ID、输入连接、滤镜区域与 CSS backdrop-filter 由调用方提供，示例见 showcase/index.html 和 main.js。

为使图与玻璃表面一一对应，应使用 filterUnits/primitiveUnits=userSpaceOnUse，并将 filter/feImage 的 x/y 设为零，width/height 设为实际表面尺寸；图尺寸变化时重新生成位移图。避免在零尺寸 SVG viewport 下使用原语百分比宽高，否则部分浏览器会采到错误区域。仅语法层面的 CSS.supports 无法证明 SVG backdrop 引用已正确渲染，enabled 是消费方显式的功能开关，真实支持必须在目标引擎检查。

返回只读 enabled、update、dispose。强制颜色、减少透明度或减少动态效果时 scale 归零。减少透明度/无 backdrop 支持时仍由已有 bindGlassMaterial 提供不透明表面；宿主不支持 SVG 背景滤镜时，应关闭 URL 引用，保留普通玻璃或不透明表面。销毁移除媒体监听并恢复原 SVG 属性。它与 bindGlassMaterial 分别拥有 SVG 图和材质层，能够组合使用而不争用同一元素样式。

位移语义依据 [W3C Filter Effects 的 feDisplacementMap](https://www.w3.org/TR/filter-effects/#feDisplacementMapElement)。
### 可选柔边

在 `bindGlassMaterial` 的元素参数中传入 `edge: {inner, outer}`，同时在材质配置中传入 `edge: {innerShadow, outerShadow, maskImage, opacity}`。前三个值分别是 CSS 内阴影、外阴影和遮罩图像，`opacity` 取 0 到 1。两层元素须属于该实例，并与其他材质层互异。将 outer 放在 lens 后方的视觉层，inner 放在裁切圆角的 lens 内侧。文字保持在两层之上。材质切为不透明时会收起这两层的光影，销毁时恢复元素原有样式。

明暗背景的具体传参见 [测试页实现](../showcase/glass-clock.js)。公共库不保存演示参数。

## 玻璃贴图 URL

`createLiquidGlassDisplacementMapURL(geometry)` 接受与像素接口相同的参数，返回能直接用于 `bindGlassRefraction` 的不透明 RGB 位图 data URL。调用同步完成，可用于首次绘制前设置 SVG 的 `feImage`。页面继续决定纹理采样尺寸、光学参数与缓存策略。与未压缩像素的接口相比，URL 额外占用与像素数成正比的内存。对需要像素数组的调用方，继续使用 `createLiquidGlassDisplacementMap`。
