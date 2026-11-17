import { Renderer } from '@openuidev/react-lang';
import { RichUiEnvContext, richUiLibrary, type RichUiEnv } from './library';

/**
 * Server tekshirgan OpenUI Lang blokini chizadi. Alohida fayl — `lazy` bilan
 * yuklanadi: kutubxona faqat bloki bor javob ochilganda keladi.
 */
export default function RichUiView({ ui, env }: { ui: string; env: RichUiEnv }) {
  return (
    <RichUiEnvContext.Provider value={env}>
      <div className="not-prose">
        <Renderer response={ui} library={richUiLibrary} />
      </div>
    </RichUiEnvContext.Provider>
  );
}
