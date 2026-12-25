// Parameters for this showcase consumer only. Never exported by the public library.
export const themeConfiguration = mode => ({
  mode, variables: { '--demo-pad': '18px' },
  light: { '--demo-bg': '#fff', '--demo-fg': '#171717', '--demo-muted': '#595959', '--demo-edge': '#ccc' },
  dark: { '--demo-bg': '#111', '--demo-fg': '#f5f5f5', '--demo-muted': '#bcbcbc', '--demo-edge': '#505050' },
  required: ['--demo-pad', '--demo-bg', '--demo-fg', '--demo-muted', '--demo-edge'],
});
export const timing = (duration = 650, fill = 'both') => ({ duration, delay: 0, easing: 'cubic-bezier(.22,.8,.25,1)', iterations: 1, direction: 'normal', fill });
export const glassConfiguration = (blur, opacity, solid = false) => {
  const alpha = opacity / 100;
  const tint = `light-dark(rgb(255 255 255 / ${alpha}), rgb(0 0 0 / ${alpha}))`;
  return {
    surface: { background: solid ? 'var(--glass-solid)' : tint, 'backdrop-filter': solid ? 'none' : `blur(${blur}px)` },
    lens: { 'border-radius': 'inherit' },
    fallback: { surface: { background: 'var(--glass-solid)', 'backdrop-filter': 'none' }, lens: { 'border-radius': 'inherit' } },
    lighting: { idleX: .28, idleY: .2 }, press: { scale: .975, timing: timing(230), reducedMotion: 'system' },
  };
};
export const workspaceOptions = [
  { value: 'design', label: '设计工作室', disabled: false }, { value: 'development', label: '开发实验室', disabled: false },
  { value: 'archive', label: '旧版归档（暂不可用）', disabled: true }, { value: 'personal', label: '个人工作空间', disabled: false },
];
export const suggestionOptions = ['分层玻璃', '磨砂玻璃', '主题切换', '动效实验', '组件交互'].map(label => ({ value: label, label, disabled: false }));
