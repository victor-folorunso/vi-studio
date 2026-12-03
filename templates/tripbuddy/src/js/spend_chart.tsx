// Vi's escape hatch: a .tsx file in src/ joins the project. This component is used in
// money_page.vi as spend_chart(amounts(), budget); the values fill the props in order.
// It uses plain React Native views, so it needs no package and runs on the web too.
import { View, Text } from 'react-native';

const BAR_HEIGHT = 120;

export function spend_chart({ values, budget }: { values: number[]; budget: number }) {
  const biggest = Math.max(...values, 1);
  const total = values.reduce((a, b) => a + b, 0);
  const share = total / Math.max(budget, 1);
  const over = total > budget;
  const muted = 'rgb(127,127,127)';
  return (
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: BAR_HEIGHT + 18, gap: 8 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Text style={{ fontSize: 10, color: muted }} numberOfLines={1}>
              {Math.round(v)}
            </Text>
            <View
              style={{
                alignSelf: 'stretch',
                height: Math.max(6, (v / biggest) * BAR_HEIGHT),
                borderTopLeftRadius: 8,
                borderTopRightRadius: 8,
                borderBottomLeftRadius: 3,
                borderBottomRightRadius: 3,
                backgroundColor: v === biggest ? '#0ea5e9' : '#7dd3fc',
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: 'rgba(127,127,127,0.2)', overflow: 'hidden' }}>
        <View
          style={{
            width: `${Math.min(100, share * 100)}%`,
            height: 10,
            borderRadius: 5,
            backgroundColor: over ? '#ef4444' : '#22c55e',
          }}
        />
      </View>
      <Text style={{ fontSize: 12, color: muted }}>
        {Math.round(share * 100)}% of the budget{over ? ' (over!)' : ''}
      </Text>
    </View>
  );
}
