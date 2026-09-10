import { View } from 'react-native';
import { parseRuleText, type RuleInlineToken } from '@/modules/rules';
import { Text } from '~/components/ui';

/**
 * Qoida matnini mobilda chizadi.
 *
 * Parser web bilan ULASHILGAN (`@/modules/rules` → Metro aliasi orqali
 * o'sha faylning o'zi). Bu yerda faqat React Native ko'rinishi: matn hech
 * qachon HTML sifatida bajarilmaydi, chunki RN da HTML tushunchasi yo'q.
 */
export function RuleText({ body }: { body: string }) {
  const blocks = parseRuleText(body);

  return (
    <View className="gap-3">
      {blocks.map((block, i) => {
        if (block.type === 'heading') {
          return (
            <Text key={i} variant="label" tone="muted" className="uppercase">
              <Inline tokens={block.tokens} />
            </Text>
          );
        }

        if (block.type === 'bullets' || block.type === 'steps') {
          return (
            <View key={i} className="gap-2">
              {block.items.map((item, j) => (
                <View key={j} className="flex-row gap-2">
                  <Text tone="muted" className="w-5">
                    {block.type === 'steps' ? `${j + 1}.` : '•'}
                  </Text>
                  <Text className="flex-1">
                    <Inline tokens={item} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        return (
          <Text key={i}>
            <Inline tokens={block.tokens} />
          </Text>
        );
      })}
    </View>
  );
}

function Inline({ tokens }: { tokens: RuleInlineToken[] }) {
  return (
    <>
      {tokens.map((token, i) =>
        token.bold ? (
          <Text key={i} variant="bodyStrong">
            {token.text}
          </Text>
        ) : (
          <Text key={i}>{token.text}</Text>
        ),
      )}
    </>
  );
}
