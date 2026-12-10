import type { ModelCapabilities } from './provider.js';
export declare const decisionInputKinds: readonly [{
    readonly id: 'text';
    readonly title: 'Text or JSON';
    readonly translations: {
        readonly 'zh-CN': '文本或 JSON';
    };
}, {
    readonly id: 'image';
    readonly title: 'Image';
    readonly translations: {
        readonly 'zh-CN': '图片';
    };
}, {
    readonly id: 'audio';
    readonly title: 'Audio';
    readonly translations: {
        readonly 'zh-CN': '音频';
    };
}, {
    readonly id: 'video';
    readonly title: 'Video';
    readonly translations: {
        readonly 'zh-CN': '视频';
    };
}, {
    readonly id: 'document';
    readonly title: 'PDF';
    readonly translations: {
        readonly 'zh-CN': 'PDF';
    };
}];
export declare function decisionInputs(capabilities: ModelCapabilities): string[];
//# sourceMappingURL=decision-inputs.d.ts.map