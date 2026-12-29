import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { boardingFor, type Flight } from '@/lib/api';
import { getDraft, setDraft } from '@/lib/checkin-draft';
import { BackHeader, Btn, C, Chip, ErrorText, Field, font, Glass, Icon, Label, Mono, Note, Rise, Screen, Small, Title, Verified } from '@/ui/kit';
import { PickerSheet } from '@/ui/picker-sheet';

// Airlines flying from Delhi T3. "Other" takes any two-character code.
const AIRLINES = [
  { code: '6E', name: 'IndiGo' },
  { code: 'AI', name: 'Air India' },
  { code: 'IX', name: 'Air India Express' },
  { code: 'QP', name: 'Akasa Air' },
  { code: 'SG', name: 'SpiceJet' },
] as const;

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Kit board "Flight-manual". There's no schedule look-up yet (spike HOP-007): you type the departure
// time and boarding is estimated at 30 minutes before. Saved only to your private travel data.
export default function FlightManual() {
  const where = getDraft().where;
  const [opened] = useState(() => new Date());
  const today = day(opened);
  const [airline, setAirline] = useState<string>('6E');
  const [other, setOther] = useState(false);
  const [otherCode, setOtherCode] = useState('');
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState<Date | null>(null);
  const [sheet, setSheet] = useState<null | 'date' | 'time'>(null);

  if (!where) return <Redirect href={'/check-in' as never} />;

  const code = other ? otherCode.toUpperCase() : airline;
  const name = other ? code : AIRLINES.find((a) => a.code === airline)?.name ?? code;
  const num = number.toUpperCase().replace(/\s/g, '').replace(new RegExp(`^${code}`), '');
  const departs = time ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes()) : null;
  const tooSoon = !!departs && departs.getTime() < opened.getTime() + 45 * 60_000;
  const ok = /^[A-Z0-9]{2}$/.test(code) && /^[0-9]{1,4}[A-Z]?$/.test(num) && !!departs && !tooSoon;
  const dayLabel = date.getTime() === today.getTime() ? `Today, ${date.getDate()} ${MONTHS[date.getMonth()]}`
    : date.getTime() === addDays(today, 1).getTime() ? `Tomorrow, ${date.getDate()} ${MONTHS[date.getMonth()]}`
    : `${date.getDate()} ${MONTHS[date.getMonth()]}`;

  function confirm() {
    if (!ok || !departs) return;
    const flight: Flight = { airline: code, number: num, date: iso(date), departsAt: departs };
    setDraft({ flight });
    router.push('/zone' as never);
  }

  return (
    <Screen header={<BackHeader onBack={() => router.back()} right={<Small>Step 2 of 3</Small>} />}
      footer={<Btn title="Confirm flight" onPress={confirm} disabled={!ok} />}>
      <Rise d={1} style={{ marginTop: 20 }}><Title parts="Enter your flight" /></Rise>
      <Rise d={1}><Small style={{ marginTop: 8 }}>Type it as it’s on your ticket. Nothing is shared.</Small></Rise>

      <Rise d={2} style={{ marginTop: 22, gap: 8 }}>
        <Label>Airline</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {AIRLINES.map((a) => <Chip key={a.code} title={a.name} h={38} on={!other && airline === a.code} onPress={() => { setOther(false); setAirline(a.code); }} />)}
          <Chip title="Other" icon="plus" h={38} on={other} outline={!other} onPress={() => setOther(true)} />
        </View>
        {other ? <Field value={otherCode} onChangeText={(t) => setOtherCode(t.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2))} placeholder="Airline code, like UK"
          autoCapitalize="characters" autoCorrect={false} mono accessibilityLabel="Airline code" /> : null}
      </Rise>

      <Rise d={3} style={{ marginTop: 18, flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Flight number" value={number} onChangeText={setNumber} placeholder={`${code || '6E'} 2417`} mono
            autoCapitalize="characters" autoCorrect={false} keyboardType="default" maxLength={8} />
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <Label>Date</Label>
          <Pick label={`Flight date, ${dayLabel}`} text={dayLabel} onPress={() => setSheet('date')} />
        </View>
      </Rise>

      <Rise d={3} style={{ marginTop: 18, gap: 8 }}>
        <Label>Departs</Label>
        <Pick label={time ? `Departure time, ${hhmm(time)}` : 'Departure time'} text={time ? hhmm(time) : 'Pick the time'} mono={!!time} dim={!time} onPress={() => setSheet('time')} />
      </Rise>

      {ok && departs ? (
        <Rise d={0}>
          <Glass strong rim r={22} style={{ marginTop: 18, padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Verified size={22} />
              <Text style={{ fontFamily: font.semibold, fontSize: 14, color: '#fff' }}>Your flight</Text>
              <Label style={{ marginLeft: 'auto' }}>{name} · {code} {num}</Label>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View>
                <Mono style={{ fontSize: 26, letterSpacing: 4 }}>{where.airport_iata}</Mono>
                <Label style={{ marginTop: 4 }}>{where.terminal_name}</Label>
              </View>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line3 }} />
              <Icon name="plane" size={18} color={C.text2} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Small>Departs <Mono style={{ fontSize: 14 }}>{hhmm(departs)}</Mono></Small>
              <Small>Boarding around <Mono style={{ fontSize: 14 }}>{hhmm(boardingFor(departs))}</Mono></Small>
            </View>
          </Glass>
        </Rise>
      ) : null}
      {tooSoon ? <View style={{ marginTop: 14 }}><ErrorText>That flight leaves within 45 minutes, too soon to meet anyone. Safe flight!</ErrorText></View> : null}

      <Rise d={4}><Note icon="lock" style={{ marginTop: 18 }}>Your flight stays private. Others only see a rough range like “~45 min free”.</Note></Rise>

      <PickerSheet visible={sheet === 'date'} title="Flight date" mode="date" value={date} minimumDate={today} maximumDate={addDays(today, 30)}
        onCancel={() => setSheet(null)} onDone={(d) => { setDate(day(d)); setSheet(null); }} />
      <PickerSheet visible={sheet === 'time'} title="Departure time" mode="time" doneTitle="Use this time"
        value={time ?? new Date(Math.ceil((opened.getTime() + 2 * 3600_000) / 300_000) * 300_000)} onCancel={() => setSheet(null)} onDone={(d) => { setTime(d); setSheet(null); }} />
    </Screen>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Looks like a Field, opens a picker sheet.
function Pick({ text, label, onPress, mono, dim }: { text: string; label: string; onPress: () => void; mono?: boolean; dim?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { Keyboard.dismiss(); onPress(); }}>
      <Glass r={16} style={{ minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: mono ? font.mono : font.regular, fontSize: 16, color: dim ? C.text3 : '#fff' }}>{text}</Text>
        <Icon name={mono || dim ? 'clock' : 'calendar'} size={16} color={C.text3} />
      </Glass>
    </Pressable>
  );
}
