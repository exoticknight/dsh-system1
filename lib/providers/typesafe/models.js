export const TYPESAFE_MODELS = [
    { id: 'jev-latest' },
    { id: 'jev-preview' },
    { id: 'jev-1.16.0' },
    { id: 'jev-1.14.0' },
    { id: 'jev-1.13.0' },
];
export function supportsTypesafeBox(model) {
    return model === 'jev-1.16.0' || model === 'jev-1.14.0' || model === 'jev-preview';
}
//# sourceMappingURL=models.js.map