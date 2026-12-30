import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Btn, C, Glass, Label } from './kit';

/** A glass sheet with the system date or time wheel, used for birthday, flight date and departure time. */
export function PickerSheet({ visible, title, mode, value, minimumDate, maximumDate, onCancel, onDone, doneTitle = 'Use this date' }: {
  visible: boolean; title: string; mode: 'date' | 'time'; value: Date; minimumDate?: Date; maximumDate?: Date;
  onCancel: () => void; onDone: (d: Date) => void; doneTitle?: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {/* Keyed on `value` so each opening starts from the current choice. */}
      {visible ? <Sheet key={value.getTime()} {...{ title, mode, value, minimumDate, maximumDate, onCancel, onDone, doneTitle }} /> : null}
    </Modal>
  );
}

function Sheet({ title, mode, value, minimumDate, maximumDate, onCancel, onDone, doneTitle }: {
  title: string; mode: 'date' | 'time'; value: Date; minimumDate?: Date; maximumDate?: Date;
  onCancel: () => void; onDone: (d: Date) => void; doneTitle: string;
}) {
  const [picked, setPicked] = useState(value);
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      {/* The backdrop sits behind the sheet, not around it, so screen readers can reach the sheet. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} onPress={onCancel} />
      <View style={{ margin: 12, marginBottom: 34 }}>
        <Glass strong rim r={28} style={{ padding: 16, gap: 8, backgroundColor: C.bg }}>
          <Label>{title}</Label>
          <DateTimePicker value={picked} mode={mode} display="spinner" themeVariant="dark" textColor="#fff" minuteInterval={mode === 'time' ? 5 : undefined}
            minimumDate={minimumDate} maximumDate={maximumDate} onChange={(_e, d) => d && setPicked(d)} />
          <Btn title={doneTitle} onPress={() => onDone(picked)} />
          <Btn title="Cancel" kind="ghost" onPress={onCancel} />
        </Glass>
      </View>
    </View>
  );
}
