import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const sidebars: SidebarsConfig = {
  // Keep the learning path explicit so new files do not change its order.
  tutorialSidebar: [
    {type: 'doc', id: 'intro', label: '序'},
    {type: 'doc', id: 'install', label: '安装'},
    {type: 'doc', id: 'first_workflow', label: '第一个工作流'},
    {type: 'doc', id: 'custom_nodes', label: '第三方节点管理与安装'},
    {type: 'doc', id: 'style_and_lora', label: '画风微调与LoRA挂载'},
    {
      type: 'category',
      label: '第三方节点与工具篇',
      collapsed: false,
      items: [
        {type: 'doc', id: 'thirdparty/lora_tester', label: 'XY画风测试器 (LoraTester)'},
        {type: 'doc', id: 'thirdparty/anima_artist_mixer', label: '多画师混合 (Anima-Artist-Mixer)'},
      ],
    },
    {
      type: 'category',
      label: '理论篇',
      collapsed: false,
      items: [
        {type: 'doc', id: 'theory/generation_basics', label: '生图基本原理'},
      ],
    },
  ],
};

export default sidebars;
