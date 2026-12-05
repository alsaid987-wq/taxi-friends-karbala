import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';

import auth from '@react-native-firebase/auth';

function normalizeIraqiPhone(raw) {
  let phone = raw.replace(/[\s()-]/g, '');

  if (phone.startsWith('00964')) {
    phone = '+964' + phone.substring(5);
  } else if (phone.startsWith('0')) {
    phone = '+964' + phone.substring(1);
  } else if (phone.startsWith('7')) {
    phone = '+964' + phone;
  }

  if (!/^\+9647\d{9}$/.test(phone)) {
    throw new Error('أدخل رقم هاتف عراقي صحيح، مثال: 07XXXXXXXXX');
  }

  return phone;
}

function getFare(from, to) {
  if (!from || !to) return null;

  if (from === to && from === 'مركز كربلاء') {
    return 3000;
  }

  const outside = ['الهندية', 'الحسينية'];

  if (
    (from === 'مركز كربلاء' && outside.includes(to)) ||
    (to === 'مركز كربلاء' && outside.includes(from))
  ) {
    return 8000;
  }

  return null;
}

export default function App() {
  const [role, setRole] = useState('passenger');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [car, setCar] = useState('');
  const [carModel, setCarModel] = useState('');
  const [carColor, setCarColor] = useState('');
  const [plate, setPlate] = useState('');

  const [confirmation, setConfirmation] = useState(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);

  const [loggedIn, setLoggedIn] = useState(false);
  const [from, setFrom] = useState('مركز كربلاء');
  const [to, setTo] = useState('الهندية');
  const [rideRequested, setRideRequested] = useState(false);
  const [available, setAvailable] = useState(false);

  const fare = getFare(from, to);

  async function sendVerificationCode() {
    if (!name.trim()) {
      Alert.alert('تنبيه', 'اكتب اسمك أولاً');
      return;
    }

    if (role === 'driver' && (!car.trim() || !carModel.trim() || !carColor.trim() || !plate.trim())) {
      Alert.alert('تنبيه', 'أكمل نوع السيارة وموديلها ولونها ورقم لوحتها');
      return;
    }

    let internationalPhone;

    try {
      internationalPhone = normalizeIraqiPhone(phone);
    } catch (error) {
      Alert.alert('رقم الهاتف', error.message);
      return;
    }

    try {
      setSendingCode(true);

      const result = await auth().signInWithPhoneNumber(internationalPhone);

      setConfirmation(result);
      Alert.alert('تم الإرسال', 'أدخل رمز التحقق الذي وصلك برسالة SMS');
    } catch (error) {
      console.log('SMS error:', error);
      Alert.alert(
        'تعذر إرسال الرمز',
        error.message || 'تأكد من إعدادات Firebase واتصال الإنترنت'
      );
    } finally {
      setSendingCode(false);
    }
  }

  async function verifyPhoneCode() {
    if (!verificationCode.trim()) {
      Alert.alert('تنبيه', 'أدخل رمز التحقق');
      return;
    }

    try {
      setVerifyingCode(true);

      await confirmation.confirm(verificationCode.trim());

      setLoggedIn(true);
      setConfirmation(null);
      setVerificationCode('');

      Alert.alert('أهلاً بك', 'تم التحقق من رقم هاتفك بنجاح');
    } catch (error) {
      console.log('Verification error:', error);
      Alert.alert('رمز غير صحيح', 'تأكد من الرمز وحاول مرة أخرى');
    } finally {
      setVerifyingCode(false);
    }
  }

  async function logout() {
    try {
      await auth().signOut();
    } catch (error) {
      console.log(error);
    }

    setLoggedIn(false);
    setConfirmation(null);
    setRideRequested(false);
    setAvailable(false);
  }

  function requestRide() {
    if (!fare) {
      Alert.alert('تنبيه', 'هذه التسعيرة غير متوفرة حالياً');
      return;
    }

    setRideRequested(true);

    Alert.alert(
      'تم تسجيل طلبك',
      'تم تسجيل الطلب على هذه النسخة التجريبية. ربط الطلبات بين الراكب والسائق يحتاج إلى إكمال قاعدة البيانات.'
    );
  }

  function chooseArea(value, setter) {
    setter(value);
    setRideRequested(false);
  }

  function areaButton(title, value, selected, onPress) {
    return (
      <TouchableOpacity
        key={value}
        style={[styles.areaButton, selected && styles.selectedArea]}
        onPress={onPress}
      >
        <Text style={[styles.areaText, selected && styles.selectedAreaText]}>
          {title}
        </Text>
      </TouchableOpacity>
    );
  }

  if (!loggedIn) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.logo}>🚕</Text>
        <Text style={styles.title}>تكسي الأصدقاء</Text>
        <Text style={styles.subtitle}>مشوارك بأمان وراحة</Text>

        {!confirmation ? (
          <>
            <Text style={styles.sectionTitle}>اختر نوع الحساب</Text>

            <View style={styles.row}>
              <TouchableOpacity
                style={[styles.roleButton, role === 'passenger' && styles.activeRole]}
                onPress={() => setRole('passenger')}
              >
                <Text style={styles.buttonText}>راكب</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleButton, role === 'driver' && styles.activeRole]}
                onPress={() => setRole('driver')}
              >
                <Text style={styles.buttonText}>سائق</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>اسم الراكب أو السائق</Text>
            <TextInput
              style={styles.input}
              placeholder="اكتب الاسم الكامل"
              value={name}
              onChangeText={setName}
              textAlign="right"
            />

            <Text style={styles.inputLabel}>رقم الهاتف</Text>
            <TextInput
              style={styles.input}
              placeholder="07XXXXXXXXX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              textAlign="right"
            />

            {role === 'driver' && (
              <>
                <Text style={styles.inputLabel}>اسم السيارة / النوع</Text>
                <TextInput
                  style={styles.input}
                  placeholder="مثال: تويوتا كامري"
                  value={car}
                  onChangeText={setCar}
                  textAlign="right"
                />

                <Text style={styles.inputLabel}>موديل السيارة</Text>
                <TextInput
                  style={styles.input}
                  placeholder="مثال: 2022"
                  value={carModel}
                  onChangeText={setCarModel}
                  textAlign="right"
                />

                <Text style={styles.inputLabel}>لون السيارة</Text>
                <TextInput
                  style={styles.input}
                  placeholder="مثال: أبيض"
                  value={carColor}
                  onChangeText={setCarColor}
                  textAlign="right"
                />

                <Text style={styles.inputLabel}>رقم لوحة السيارة</Text>
                <TextInput
                  style={styles.input}
                  placeholder="اكتب رقم اللوحة"
                  value={plate}
                  onChangeText={setPlate}
                  textAlign="right"
                />
              </>
            )}

            <TouchableOpacity
              style={styles.mainButton}
              onPress={sendVerificationCode}
              disabled={sendingCode}
            >
              {sendingCode ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>إرسال رمز التحقق</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.sectionTitle}>التحقق من رقم الهاتف</Text>

            <Text style={styles.inputLabel}>رمز التحقق المرسل برسالة SMS</Text>
            <TextInput
              style={styles.input}
              placeholder="أدخل الرمز المكوّن من 6 أرقام"
              value={verificationCode}
              onChangeText={setVerificationCode}
              keyboardType="number-pad"
              textAlign="center"
              maxLength={6}
            />

            <TouchableOpacity
              style={styles.mainButton}
              onPress={verifyPhoneCode}
              disabled={verifyingCode}
            >
              {verifyingCode ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>تأكيد الرمز</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                setConfirmation(null);
                setVerificationCode('');
              }}
            >
              <Text style={styles.secondaryText}>تغيير رقم الهاتف</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>🚕</Text>
      <Text style={styles.title}>تكسي الأصدقاء</Text>
      <Text style={styles.subtitle}>أهلاً {name}</Text>

      {role === 'passenger' ? (
        <>
          <Text style={styles.sectionTitle}>حدد منطقة الانطلاق</Text>

          {['مركز كربلاء', 'الهندية', 'الحسينية'].map(value =>
            areaButton(value, value, from === value, () => chooseArea(value, setFrom))
          )}

          <Text style={styles.sectionTitle}>حدد الوجهة</Text>

          {['مركز كربلاء', 'الهندية', 'الحسينية'].map(value =>
            areaButton(value, value, to === value, () => chooseArea(value, setTo))
          )}

          <View style={styles.fareBox}>
            <Text style={styles.fareText}>
              الأجرة: {fare ? `${fare} دينار` : 'غير متوفرة'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={requestRide}
          >
            <Text style={styles.buttonText}>اطلب تكسي</Text>
          </TouchableOpacity>

          {rideRequested && (
            <Text style={styles.note}>
              تم تسجيل الطلب على هذه النسخة التجريبية
            </Text>
          )}
        </>
      ) : (
        <>
          <Text style={styles.sectionTitle}>حساب السائق</Text>
          <Text style={styles.info}>اسم السائق: {name}</Text>
          <Text style={styles.info}>رقم الهاتف: {phone}</Text>
          <Text style={styles.info}>اسم السيارة: {car}</Text>
          <Text style={styles.info}>موديل السيارة: {carModel}</Text>
          <Text style={styles.info}>اللون: {carColor}</Text>
          <Text style={styles.info}>رقم اللوحة: {plate}</Text>

          <TouchableOpacity
            style={[styles.mainButton, available && styles.availableButton]}
            onPress={() => setAvailable(!available)}
          >
            <Text style={styles.buttonText}>
              {available ? 'أنت متاح لاستقبال الطلبات' : 'تفعيل استقبال الطلبات'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.note}>
            استقبال طلبات الركاب مباشرة يحتاج إلى إكمال ربط قاعدة البيانات.
          </Text>
        </>
      )}

      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutText}>تسجيل الخروج</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#f5f7f5',
    alignItems: 'center',
    padding: 22,
    paddingTop: 55,
  },
  logo: {
    fontSize: 55,
    marginBottom: 8,
  },
  title: {
    fontSize: 29,
    fontWeight: 'bold',
    color: '#168447',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#555',
    marginBottom: 28,
  },
  sectionTitle: {
    width: '100%',
    textAlign: 'right',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222',
    marginTop: 15,
    marginBottom: 12,
  },
  inputLabel: {
    width: '100%',
    textAlign: 'right',
    color: '#222',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    width: '100%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    fontSize: 16,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 15,
  },
  roleButton: {
    flex: 1,
    backgroundColor: '#777',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  activeRole: {
    backgroundColor: '#168447',
  },
  mainButton: {
    width: '100%',
    backgroundColor: '#168447',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  availableButton: {
    backgroundColor: '#2375c9',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 17,
  },
  secondaryButton: {
    padding: 15,
    marginTop: 8,
  },
  secondaryText: {
    color: '#168447',
    fontSize: 16,
  },
  areaButton: {
    width: '100%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 14,
    borderRadius: 10,
    marginBottom: 9,
  },
  selectedArea: {
    backgroundColor: '#168447',
    borderColor: '#168447',
  },
  areaText: {
    textAlign: 'center',
    fontSize: 16,
    color: '#222',
  },
  selectedAreaText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  fareBox: {
    width: '100%',
    backgroundColor: '#fff3c4',
    padding: 18,
    borderRadius: 10,
    marginTop: 12,
  },
  fareText: {
    textAlign: 'center',
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  info: {
    width: '100%',
    textAlign: 'right',
    fontSize: 17,
    marginBottom: 10,
  },
  note: {
    textAlign: 'center',
    color: '#666',
    marginTop: 15,
    lineHeight: 24,
  },
  logoutButton: {
    marginTop: 30,
    padding: 14,
  },
  logoutText: {
    color: '#b3261e',
    fontSize: 16,
  },
});
