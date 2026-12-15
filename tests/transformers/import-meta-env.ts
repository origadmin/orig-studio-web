/**
 * BUG-392: jest runs ts-jest in CJS mode, where `import.meta` is a syntax
 * error. The application uses `import.meta.env.DEV/PROD` as build-time flags
 * (rsbuild replaces them at bundle time), but jest never bundles. Replace
 * those two expressions with deterministic test-time constants BEFORE TS
 * lowering, so no production source needs to change.
 *
 * Test-time defaults: DEV=true, PROD=false — mirrors the local dev build the
 * acceptance suite targets. MODE and BASE_URL are left untouched because no
 * test currently reads them; adding support here requires a test first.
 *
 * The same transformer also injects build-time `__MOCK_MODE__` (rsbuild
 * config:40 defines it false). Without it, 12 jest tests died on
 * ReferenceError before any assertion ran.
 */
import type {TsCompilerInstance} from 'ts-jest';

export const name = 'build-time-flags';
export const version = 2;

const FLAGS: Record<string, boolean> = {
    DEV: true,
    PROD: false,
};
const GLOBAL_FLAGS: Record<string, boolean> = {
    __MOCK_MODE__: false,
};

export function factory(compiler: TsCompilerInstance) {
    const ts = compiler.configSet.compilerModule;
    return (context: any) => {
        const visit = (node: any): any => {
            // import.meta.env.DEV -> true (only when the flag is one we own)
            if (
                ts.isPropertyAccessExpression(node) &&
                ts.isPropertyAccessExpression(node.expression) &&
                ts.isMetaProperty(node.expression.expression) &&
                node.expression.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
                node.expression.name?.text === 'env' &&
                Object.prototype.hasOwnProperty.call(FLAGS, node.name.text)
            ) {
                return FLAGS[node.name.text]
                    ? context.factory.createTrue()
                    : context.factory.createFalse();
            }
            // Bare build-time global (__MOCK_MODE__) -> false.
            if (
                ts.isIdentifier(node) &&
                Object.prototype.hasOwnProperty.call(GLOBAL_FLAGS, node.text)
            ) {
                return GLOBAL_FLAGS[node.text]
                    ? context.factory.createTrue()
                    : context.factory.createFalse();
            }
            return ts.visitEachChild(node, visit, context);
        };
        return (sourceFile: any) => ts.visitNode(sourceFile, visit);
    };
}
