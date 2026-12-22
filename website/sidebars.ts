import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const sidebars: SidebarsConfig = {
  // Keep the learning path explicit so new files do not change its order.
  tutorialSidebar: [
    {
      type: 'category',
      label: '基础',
      customProps: {sectionId: 'basics'},
      collapsed: false,
      // items: ['intro', 'install', 'first_workflow', 'custom_nodes'],
      items: ['intro', 'install', 'first_workflow'],
    },
    {
      type: 'category',
      label: '模型',
      customProps: {sectionId: 'models'},
      collapsed: true,
      items: [
        {
          type: 'category',
          label: 'Anima',
          link: {type: 'doc', id: 'model/anima/index'},
          customProps: {modelId: 'anima'},
          collapsed: false,
          // items: ['style_and_lora', 'thirdparty/anima_artist_mixer'],
          items: [],
        },
      ],
    },
    {
      type: 'category',
      label: '理论',
      customProps: {sectionId: 'tools'},
      collapsed: true,
      items: ['theory/generation_basics', 'theory/terms'],
    },
    // {
    //   type: 'category',
    //   label: '其它工具',
    //   customProps: {sectionId: 'tools'},
    //   collapsed: true,
    //   items: ['thirdparty/lora_tester'],
    // },
  ],
};

export default sidebars;
