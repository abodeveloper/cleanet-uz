import { useMemo } from 'react';
import { parseRuleText, type RuleInlineToken } from '@/modules/rules';

/**
 * Qoida matnini chizadi.
 *
 * Matn cheklangan markdown bo'lib saqlanadi va `parseRuleText` bilan
 * bloklarga ajratiladi (ulashilgan qatlam — mobil ham shu parserni
 * ishlatadi). Bu yerda faqat WEB uslubi qo'yiladi: xom HTML hech qachon
 * bajarilmaydi, chunki matn `dangerouslySetInnerHTML` ga berilmaydi.
 */
export function RuleTextView({ body }: { body: string }) {
  const blocks = useMemo(() => parseRuleText(body), [body]);

  return (
    <div className="space-y-3 text-[13.5px] leading-relaxed text-foreground/90">
      {blocks.map((block, i) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={i}
              className="pt-1 text-[13px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              <Inline tokens={block.tokens} />
            </h4>
          );
        }

        if (block.type === 'bullets') {
          return (
            <ul key={i} className="space-y-1.5 pl-1">
              {block.items.map((item, j) => (
                <li key={j} className="flex gap-2.5">
                  <span
                    aria-hidden
                    className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60"
                  />
                  <span>
                    <Inline tokens={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'steps') {
          return (
            <ol key={i} className="space-y-1.5">
              {block.items.map((item, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-[0.1rem] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold tabular-nums text-muted-foreground">
                    {j + 1}
                  </span>
                  <span>
                    <Inline tokens={item} />
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={i}>
            <Inline tokens={block.tokens} />
          </p>
        );
      })}
    </div>
  );
}

function Inline({ tokens }: { tokens: RuleInlineToken[] }) {
  return (
    <>
      {tokens.map((token, i) =>
        token.bold ? (
          <strong key={i} className="font-semibold text-foreground">
            {token.text}
          </strong>
        ) : (
          <span key={i}>{token.text}</span>
        ),
      )}
    </>
  );
}
