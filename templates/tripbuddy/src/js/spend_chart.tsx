// Vi's escape hatch: a .tsx file in src/ joins the project. This component is used in
// money_page.vi as spend_chart(amounts(), budget); the values fill the props in order.
// It uses plain React Native views, so it needs no package and runs on the web too.
import { View, Text } from 'react-native';

export function spend_chart({ values, budget }: { values: number[]; budget: number }) {
  const biggest = Math.max(budget, ...values, 1);
  const total = values.reduce((a, b) => a + b, 0);
  const over = total > budget;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 6 }}>
        {values.map((v, i) => (
          <View
            key={i}
            style={{ flex: 1, height: Math.max(4, (v / biggest) * 90), borderRadius: 6, backgroundColor: '#38bdf8' }}
          />
        ))}
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: 'rgba(127,127,127,0.25)', overflow: 'hidden' }}>
        <View
          style={{
            width: `${Math.min(100, (total / Math.max(budget, 1)) * 100)}%`,
            height: 10,
            backgroundColor: over ? '#ef4444' : '#22c55e',
          }}
        />
      </View>
      <Text style={{ fontSize: 12, color: 'rgb(127,127,127)' }}>
        {Math.round((total / Math.max(budget, 1)) * 100)}% of the budget
      </Text>
    </View>
  );
}
