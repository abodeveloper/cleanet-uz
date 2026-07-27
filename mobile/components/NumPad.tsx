import { Pressable, StyleSheet, Text, View } from 'react-native';

interface NumPadProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', '⌫'];

export function NumPad({ value, onChange, onSubmit }: NumPadProps) {
  const handlePress = (key: string) => {
    if (key === '⌫') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === '-') {
      if (value.includes('-')) return;
      onChange(value + '-');
      return;
    }
    onChange(value + key);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.display}>{value || '1055-1'}</Text>
      <View style={styles.grid}>
        {KEYS.map((key) => (
          <Pressable
            key={key}
            style={styles.key}
            onPress={() => handlePress(key)}
          >
            <Text style={styles.keyText}>{key}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable style={styles.submit} onPress={onSubmit}>
        <Text style={styles.submitText}>Qidirish</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 16 },
  display: {
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
    color: '#0f766e',
    letterSpacing: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  key: {
    width: '30%',
    minWidth: 96,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '600' },
  submit: {
    backgroundColor: '#0d9488',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});

export function isValidShortId(value: string) {
  return /^\d+-\d+$/.test(value);
}
