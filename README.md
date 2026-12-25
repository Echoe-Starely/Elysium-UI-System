# Elysium UI System

`@elysium/ui` 是一个零运行时依赖的浏览器组件行为库。它处理键盘导航、焦点管理、主题切换、动画的中断与恢复等交互。应用提供 HTML、样式、配色和动效参数，可以在同一页面上为不同容器设置独立的主题。

## 本地运行

使用 Node.js 22.12 或更高版本。在仓库根目录运行以下命令。

```sh
npm run check
npm run dev
```

打开 [本地展示页](http://127.0.0.1:5180/) 体验下拉选择、分段控件、对话框和通知。展示页的参数与样式只在示例中生效。

## 让两个面板使用不同主题

在库目录执行 `npm pack`，然后在应用目录执行 `npm install /path/to/elysium-ui-3.0.0-preview.10.tgz`。下面的示例假设页面里已有两个面板。应用可以在自己的 CSS 中使用 `background: var(--surface)`。

```js
import { bindTheme } from '@elysium/ui'

const palette = {
  variables: {},
  light: { '--surface': '#f5f6f7' },
  dark: { '--surface': '#1d2024' },
  required: ['--surface']
}

const left = bindTheme(document.querySelector('#left'), { ...palette, mode: 'system' })
const right = bindTheme(document.querySelector('#right'), { ...palette, mode: 'dark' })
left.setMode('light')

// 在面板卸载时移除监听并恢复原来的变量。
function unmount() {
  left.dispose()
  right.dispose()
}
```

## 接口与示例

- [组件与行为](docs/components.md) 介绍键盘、选择、提示和动画接口。
- [玻璃材质](docs/glass-material.md) 说明如何传入光照、位移和降级参数。
- [展示页源码](showcase/main.js) 展示浏览器端的完整接入方式。
- [类型定义](src/types.d.ts) 和 [模块入口](src/index.js) 列出所有公开接口。

运行 `npm run build` 可生成 `dist/`。打包时只包含生成的模块、类型、文件摘要、包信息、说明和许可文件。

## 许可证

Elysium UI System 采用 [GNU GPL 第 3 版或任一后续版本](LICENSE)（`GPL-3.0-or-later`）。
