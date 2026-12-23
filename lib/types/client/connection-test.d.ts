import type { Context } from '@deepseek-ai/cordis';
import '@deepseek-ai/dsh-client-locale';
import type { OperationCatalogEntry } from '../contracts/operation.js';
import type { ProviderComponentBinding } from '../settings-wire.js';
interface Props {
    ctx: Context;
    binding: ProviderComponentBinding;
    models: OperationCatalogEntry['providers'][number]['models'];
    modelLabel: (id: string) => string;
    disabled?: boolean;
    locale?: string;
}
export declare function ProviderConnectionTest({ ctx, binding, models, modelLabel, disabled, locale }: Props): import("react").DetailedReactHTMLElement<{
    'aria-labelledby': string;
    style: {
        display: string;
        gap: number;
        borderBlockStart: string;
        paddingBlock: string;
    };
}, HTMLElement>;
export {};
